/* global window, document, localStorage, fetch */
(function () {
  'use strict';

  var THEME_KEY = 'pds-ia-theme';
  var VIEW_KEY = 'pds-ia-view';
  var STATUS_LIST = ['전체', '대기', '진행', '수정', '완료', '삭제'];

  function loadTheme() {
    try {
      var saved = localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore storage errors
    }
    return 'light';
  }

  function applyTheme(theme) {
    document.documentElement.className = 'theme-' + theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }

  // 보기 형태: 'breadcrumb'(브레드크럼형, 기본) / 'four'(4컬럼 분리형)
  function loadCompactDepth() {
    try {
      return localStorage.getItem(VIEW_KEY) !== 'four';
    } catch {
      return true;
    }
  }

  function saveCompactDepth(compact) {
    try {
      localStorage.setItem(VIEW_KEY, compact ? 'breadcrumb' : 'four');
    } catch {
      // ignore storage errors
    }
  }

  var state = {
    theme: loadTheme(),
    category: 'all',
    statusFilter: '전체',
    ownerFilter: '전체',
    search: '',
    compactDepth: loadCompactDepth(),
    sidebarOpen: true,
    expandedMemos: new Set(),
    categories: [],
    rows: [],
    summary: { total: 0, inProgress: 0, wait: 0, done: 0, progressRate: 0 },
    loading: true,
    error: '',
  };

  function hasValue(v) {
    return Boolean(v && String(v).trim() && String(v).trim() !== '-');
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatShortLink(link) {
    return String(link || '')
      .replace(/^\/(pages|markup)\//, '')
      .replace(/\.(html|vue)$/, '');
  }

  // link는 사이트 루트 기준(/markup/...)으로 작성 → ia/ 기준 상대 경로로 바꿔 하위 경로 배포에서도 열리게 함
  //  - 파일(.html 등): /markup/a.html → ../markup/a.html
  //  - Vue 화면(.vue 또는 확장자 없음): /markup/a.vue → ../#/markup/a (해시 라우팅)
  //  - 상대 경로·외부 주소는 그대로
  function resolveHref(link) {
    var raw = String(link || '').trim();
    if (raw.charAt(0) !== '/' || raw.charAt(1) === '/') return raw;
    var route = raw.replace(/\.vue$/, '');
    if (/\.[a-z0-9]+$/i.test(route)) return '..' + route;
    return '../#' + route;
  }

  // "2026-11-18 내용" → { date: "2026-11-18", text: "내용" }
  function parseMemo(raw) {
    var str = String(raw || '').trim();
    var match = str.match(/^(\d{4}-\d{2}-\d{2})\s+(.*)$/);
    if (match) {
      return { date: match[1], text: match[2] };
    }
    return { date: '', text: str };
  }

  // KPI 집계: 삭제 제외 / 수정은 완료에 합산 / 진척률 = Math.round(완료 / 전체 * 100)
  function calcSummary(rows) {
    var active = rows.filter(function (r) {
      return r.status !== '삭제';
    });
    var total = active.length;
    var inProgress = active.filter(function (r) {
      return r.status === '진행';
    }).length;
    var wait = active.filter(function (r) {
      return r.status === '대기';
    }).length;
    var done = active.filter(function (r) {
      return r.status === '완료' || r.status === '수정';
    }).length;
    var progressRate = total > 0 ? Math.round((done / total) * 100) : 0;
    return {
      total: total,
      inProgress: inProgress,
      wait: wait,
      done: done,
      progressRate: progressRate,
    };
  }

  function normalizeData(rawCategories) {
    var seq = 1;
    var rows = [];

    rawCategories.forEach(function (cat) {
      var catName = cat.category || cat.name || '';
      var items = Array.isArray(cat.items) ? cat.items : [];
      items.forEach(function (item) {
        var depthArr = Array.isArray(item.depth) ? item.depth.filter(Boolean) : [];
        var levels = [catName].concat(depthArr).slice(0, 4);
        var memoList = Array.isArray(item.memo) ? item.memo.filter(Boolean).map(parseMemo) : [];

        rows.push({
          no: seq++,
          categoryId: cat.id,
          category: catName,
          d1: levels[0] || '',
          d2: levels[1] || '',
          d3: levels[2] || '',
          d4: levels[3] || '',
          path: levels.slice(0, -1),
          screenName: levels[levels.length - 1] || '',
          depthLevel: levels.length,
          link: item.link || '',
          owner: item.owner || '',
          status: item.status || '대기',
          doneDate: hasValue(item.doneDate) ? String(item.doneDate).trim() : '',
          modDate: hasValue(item.modDate) ? String(item.modDate).trim() : '',
          memos: memoList,
        });
      });
    });

    var summary = calcSummary(rows);
    var categories = [{ id: 'all', name: '전체', count: summary.total }].concat(
      rawCategories.map(function (cat) {
        var items = Array.isArray(cat.items) ? cat.items : [];
        var activeCount = items.filter(function (item) {
          return item.status !== '삭제';
        }).length;
        return {
          id: cat.id,
          name: cat.category || cat.name || '',
          count: activeCount,
        };
      }),
    );

    state.rows = rows;
    state.categories = categories;
    state.summary = summary;
  }

  function getFilteredRows() {
    var q = state.search.trim().toLowerCase();
    return state.rows.filter(function (r) {
      if (state.category !== 'all' && r.categoryId !== state.category) return false;
      if (state.statusFilter !== '전체' && r.status !== state.statusFilter) return false;
      if (state.ownerFilter !== '전체' && r.owner !== state.ownerFilter) return false;
      if (q) {
        var memoStr = r.memos
          .map(function (m) {
            return (m.date ? m.date + ' ' : '') + m.text;
          })
          .join(' ');
        var hay = [r.no, r.d1, r.d2, r.d3, r.d4, r.link, r.owner, r.status, memoStr]
          .join(' ')
          .toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function renderBadge(status) {
    var map = {
      완료: 's-done',
      진행: 's-prog',
      수정: 's-rev',
      대기: 's-wait',
      삭제: 's-del',
    };
    var cls = map[status] || 's-wait';
    return (
      '<span class="badge ' +
      cls +
      '"><span class="badge-dot"></span>' +
      escapeHtml(status) +
      '</span>'
    );
  }

  function renderLink(row, strike) {
    if (!row.link) return '<span class="faded">-</span>';
    var shortText = formatShortLink(row.link);
    var href = resolveHref(row.link);
    return (
      '<a href="' +
      escapeHtml(href) +
      '" target="_blank" rel="noopener noreferrer" class="page-link ' +
      strike +
      '" title="' +
      escapeHtml(row.link) +
      '"><span>' +
      escapeHtml(shortText) +
      '</span><span class="page-link-icon">↗</span></a>'
    );
  }

  function renderDates(row) {
    var lines = [];
    if (hasValue(row.doneDate)) {
      lines.push('<div><span class="date-key">완</span>' + escapeHtml(row.doneDate) + '</div>');
    }
    if (hasValue(row.modDate)) {
      lines.push(
        '<div class="date-mod"><span class="date-key">수</span>' +
          escapeHtml(row.modDate) +
          '</div>',
      );
    }
    return lines.length ? '<div class="dates">' + lines.join('') + '</div>' : '';
  }

  function renderMemoText(m) {
    var prefix = m.date
      ? '<span class="memo-date">[' + escapeHtml(m.date.slice(5)) + ']</span>'
      : '';
    return prefix + escapeHtml(m.text);
  }

  function renderMemo(row) {
    if (!row.memos.length) return '<span class="faded">-</span>';
    var latest = row.memos[row.memos.length - 1];
    var older = row.memos.slice(0, -1).reverse();
    var open = state.expandedMemos.has(row.no);

    var html = '<div class="memo-row">';
    html += '<p class="memo-text">' + renderMemoText(latest) + '</p>';
    if (older.length) {
      html +=
        '<button type="button" class="memo-more" data-action="memo" data-no="' +
        row.no +
        '" aria-expanded="' +
        open +
        '">' +
        (open ? '접기 ▴' : '+' + older.length + ' ▾') +
        '</button>';
    }
    html += '</div>';

    if (older.length && open) {
      html +=
        '<ul class="memo-older">' +
        older
          .map(function (m) {
            return '<li>' + renderMemoText(m) + '</li>';
          })
          .join('') +
        '</ul>';
    }
    return html;
  }

  function renderBreadcrumbTable(rows) {
    return (
      '<table class="tbl-breadcrumb" style="min-width:1060px">' +
      '<thead><tr>' +
      '<th class="t-center" style="width:56px">No</th>' +
      '<th class="col-path">화면 경로 / 화면명</th>' +
      '<th class="col-link">Page 링크</th>' +
      '<th class="t-center" style="width:96px">담당자</th>' +
      '<th class="t-center" style="width:108px">진행상태</th>' +
      '<th class="t-center" style="width:144px">완료일 / 수정일</th>' +
      '<th class="col-memo">메모</th>' +
      '</tr></thead>' +
      '<tbody>' +
      rows
        .map(function (r) {
          var strike = r.status === '삭제' ? 'strike' : '';
          var pathHtml = r.path
            .map(function (d, i) {
              return (i ? '<span class="sep">›</span>' : '') + '<span>' + escapeHtml(d) + '</span>';
            })
            .join('');
          return (
            '<tr>' +
            '<td class="t-center num muted">' +
            r.no +
            '</td>' +
            '<td class="col-path nowrap">' +
            '<div class="path">' +
            pathHtml +
            '</div>' +
            '<div class="screen ' +
            strike +
            '">' +
            escapeHtml(r.screenName) +
            '</div>' +
            '</td>' +
            '<td class="col-link nowrap">' +
            renderLink(r, strike) +
            '</td>' +
            '<td class="t-center"><span class="owner">' +
            escapeHtml(r.owner) +
            '</span></td>' +
            '<td class="t-center">' +
            renderBadge(r.status) +
            '</td>' +
            '<td class="t-center">' +
            renderDates(r) +
            '</td>' +
            '<td class="col-memo">' +
            renderMemo(r) +
            '</td>' +
            '</tr>'
          );
        })
        .join('') +
      '</tbody></table>'
    );
  }

  function renderFourColumnTable(rows) {
    var prev1 = '';
    var prev2 = '';
    return (
      '<table class="tbl-four" style="min-width:1120px">' +
      '<thead><tr>' +
      '<th class="t-center col-fit">No</th>' +
      '<th class="col-d1">Depth 1</th>' +
      '<th class="col-d2">Depth 2</th>' +
      '<th class="col-d3">Depth 3</th>' +
      '<th class="col-d4">Depth 4</th>' +
      '<th>Page 링크</th>' +
      '<th class="t-center col-fit">담당자</th>' +
      '<th class="t-center col-fit">진행상태</th>' +
      '<th class="t-center col-fit">완료일 / 수정일</th>' +
      '<th class="col-memo">메모</th>' +
      '</tr></thead>' +
      '<tbody>' +
      rows
        .map(function (r) {
          var strike = r.status === '삭제' ? 'strike' : '';
          var same1 = r.d1 === prev1;
          var same2 = same1 && r.d2 === prev2;
          prev1 = r.d1;
          prev2 = r.d2;

          function depthCell(val, level, extraClass) {
            var isLeaf = r.depthLevel === level;
            var cls =
              'col-depth col-d' +
              level +
              (extraClass ? ' ' + extraClass : '') +
              (isLeaf && strike ? ' ' + strike : '');
            var style = isLeaf
              ? 'font-weight:600;color:var(--text);' + (strike ? '' : 'opacity:1')
              : '';
            return (
              '<td class="' +
              cls +
              '"' +
              (style ? ' style="' + style + '"' : '') +
              '>' +
              escapeHtml(val) +
              '</td>'
            );
          }

          return (
            '<tr>' +
            '<td class="t-center col-fit num muted">' +
            r.no +
            '</td>' +
            '<td class="col-depth col-d1 ' +
            (same1 ? 'faded' : '') +
            '"' +
            (same1 ? '' : ' style="font-weight:500"') +
            '>' +
            escapeHtml(r.d1) +
            '</td>' +
            depthCell(r.d2, 2, same2 && r.depthLevel !== 2 ? 'faded' : '') +
            depthCell(r.d3, 3, 'muted') +
            depthCell(r.d4, 4, '') +
            '<td class="nowrap">' +
            renderLink(r, strike) +
            '</td>' +
            '<td class="t-center col-fit"><span class="owner">' +
            escapeHtml(r.owner) +
            '</span></td>' +
            '<td class="t-center col-fit">' +
            renderBadge(r.status) +
            '</td>' +
            '<td class="t-center col-fit">' +
            renderDates(r) +
            '</td>' +
            '<td class="col-memo">' +
            renderMemo(r) +
            '</td>' +
            '</tr>'
          );
        })
        .join('') +
      '</tbody></table>'
    );
  }

  function renderList() {
    var rows = getFilteredRows();
    var area = document.getElementById('list-area');
    var countEl = document.getElementById('list-count');
    if (countEl) countEl.textContent = '(' + rows.length + '건)';
    if (!area) return;

    if (state.loading) {
      area.innerHTML = '<div class="empty">데이터를 불러오는 중입니다...</div>';
      return;
    }
    if (state.error) {
      area.innerHTML =
        '<div class="error-box"><strong>데이터를 불러오지 못했습니다.</strong>' +
        escapeHtml(state.error) +
        '</div>';
      return;
    }
    if (!rows.length) {
      area.innerHTML = '<div class="empty">조건에 해당하는 화면 목록이 없습니다.</div>';
      return;
    }
    area.innerHTML = state.compactDepth
      ? renderBreadcrumbTable(rows)
      : renderFourColumnTable(rows);
  }

  function render() {
    applyTheme(state.theme);
    var root = document.getElementById('root');
    if (!root) return;

    var activeCat =
      state.categories.find(function (c) {
        return c.id === state.category;
      }) || { id: 'all', name: '전체', count: 0 };

    var ownerSet = new Set();
    state.rows.forEach(function (r) {
      if (r.owner) ownerSet.add(r.owner);
    });
    var owners = ['전체'].concat(Array.from(ownerSet));
    var s = state.summary;

    root.innerHTML =
      '<main class="page">' +
      '  <section class="hero">' +
      '    <div>' +
      '      <span class="hero-label">Publishing IA</span>' +
      '      <h1 class="hero-title">전체 퍼블리싱 현황</h1>' +
      '    </div>' +
      '    <div class="kpis">' +
      '      <div class="kpi"><span class="kpi-label">전체화면</span><span class="kpi-value">' +
      s.total +
      '</span></div>' +
      '      <div class="kpi"><span class="kpi-label">진행</span><span class="kpi-value kpi-progress">' +
      s.inProgress +
      '</span></div>' +
      '      <div class="kpi"><span class="kpi-label">대기</span><span class="kpi-value kpi-wait">' +
      s.wait +
      '</span></div>' +
      '      <div class="kpi"><span class="kpi-label">완료</span><span class="kpi-value kpi-done">' +
      s.done +
      '</span></div>' +
      '      <div class="kpi"><span class="kpi-label">진척률</span><span class="kpi-value kpi-rate">' +
      s.progressRate +
      '%</span></div>' +
      '    </div>' +
      '  </section>' +
      '  <div class="body-grid' +
      (state.sidebarOpen ? '' : ' is-collapsed') +
      '">' +
      (state.sidebarOpen
        ? '    <aside class="aside">' +
          '      <div class="aside-head">' +
          '        <span class="aside-head-title">대메뉴</span>' +
          '        <button type="button" class="aside-toggle" data-action="toggle-sidebar">◀ 접기</button>' +
          '      </div>' +
          '      <nav class="nav">' +
          state.categories
            .map(function (c) {
              var active = state.category === c.id ? ' is-active' : '';
              return (
                '<button type="button" class="nav-item' +
                active +
                '" data-action="category" data-value="' +
                escapeHtml(c.id) +
                '">' +
                '<span class="nav-name">' +
                escapeHtml(c.name) +
                '</span>' +
                '<span class="nav-count">' +
                c.count +
                '</span>' +
                '</button>'
              );
            })
            .join('') +
          '      </nav>' +
          '      <div class="aside-footer">' +
          '        <div class="seg" role="group" aria-label="테마 선택">' +
          '          <button type="button" class="' +
          (state.theme === 'light' ? 'is-active' : '') +
          '" data-action="theme" data-value="light">Light</button>' +
          '          <button type="button" class="' +
          (state.theme === 'dark' ? 'is-active' : '') +
          '" data-action="theme" data-value="dark">Dark</button>' +
          '        </div>' +
          '      </div>' +
          '    </aside>'
        : '') +
      '    <section class="panel">' +
      '      <div class="panel-head">' +
      '        <div class="panel-title-wrap">' +
      (state.sidebarOpen
        ? ''
        : '<button type="button" class="btn-outline" data-action="toggle-sidebar">▶ 대메뉴 열기</button>') +
      '          <h2 class="panel-title"><span class="panel-title-cat">' +
      escapeHtml(activeCat.name) +
      '</span> 화면 산출물 리스트</h2>' +
      '          <span id="list-count" class="panel-count num"></span>' +
      '        </div>' +
      '        <button type="button" class="btn-outline" data-action="toggle-depth">' +
      (state.compactDepth
        ? '보기 전환: 4컬럼 분리형으로 보기'
        : '보기 전환: 브레드크럼 압축형으로 보기') +
      '</button>' +
      '      </div>' +
      '      <div class="filters">' +
      '        <div class="chips">' +
      STATUS_LIST.map(function (st) {
        var active = state.statusFilter === st ? ' is-active' : '';
        return (
          '<button type="button" class="chip' +
          active +
          '" data-action="status" data-value="' +
          escapeHtml(st) +
          '">' +
          escapeHtml(st) +
          '</button>'
        );
      }).join('') +
      '        </div>' +
      '        <div class="filter-right">' +
      '          <select id="owner-select" class="select" aria-label="담당자 필터">' +
      owners
        .map(function (o) {
          var selected = state.ownerFilter === o ? ' selected' : '';
          return (
            '<option value="' +
            escapeHtml(o) +
            '"' +
            selected +
            '>담당자: ' +
            escapeHtml(o) +
            '</option>'
          );
        })
        .join('') +
      '          </select>' +
      '          <input id="search-input" class="search" type="text" value="' +
      escapeHtml(state.search) +
      '" placeholder="화면명 · 링크 · 메모 검색" />' +
      '        </div>' +
      '      </div>' +
      '      <div id="list-area" class="table-wrap"></div>' +
      '    </section>' +
      '  </div>' +
      '</main>';

    renderList();
  }

  // 이벤트 위임
  document.addEventListener('click', function (e) {
    var target = e.target.closest('[data-action]');
    if (!target) return;
    var action = target.getAttribute('data-action');
    var value = target.getAttribute('data-value');

    if (action === 'theme') {
      state.theme = value === 'dark' ? 'dark' : 'light';
      render();
    } else if (action === 'category') {
      state.category = value || 'all';
      render();
    } else if (action === 'status') {
      state.statusFilter = value || '전체';
      render();
    } else if (action === 'toggle-sidebar') {
      state.sidebarOpen = !state.sidebarOpen;
      render();
    } else if (action === 'toggle-depth') {
      state.compactDepth = !state.compactDepth;
      saveCompactDepth(state.compactDepth);
      render();
    } else if (action === 'memo') {
      var no = Number(target.getAttribute('data-no'));
      if (state.expandedMemos.has(no)) state.expandedMemos.delete(no);
      else state.expandedMemos.add(no);
      renderList();
    }
  });

  document.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'owner-select') {
      state.ownerFilter = e.target.value;
      renderList();
    }
  });

  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'search-input') {
      state.search = e.target.value;
      renderList();
    }
  });

  // 오른쪽 하단 상단 이동 버튼 (스크롤 시 노출, 상단에서는 미노출)
  var scrollTopBtn = document.getElementById('scroll-top-btn');
  function updateScrollTopBtn() {
    if (!scrollTopBtn) return;
    if (window.scrollY > 240) {
      scrollTopBtn.classList.add('is-visible');
    } else {
      scrollTopBtn.classList.remove('is-visible');
    }
  }
  window.addEventListener('scroll', updateScrollTopBtn, { passive: true });
  if (scrollTopBtn) {
    scrollTopBtn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
  updateScrollTopBtn();

  // JSON 데이터 로드
  function loadData() {
    render();
    fetch('./manifest.json', { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('manifest.json 응답 오류 (' + res.status + ')');
        return res.json();
      })
      .then(function (data) {
        var files = Array.isArray(data) ? data : data && data.files;
        if (!Array.isArray(files)) throw new Error('manifest.json에는 files 배열(또는 파일명 배열)이 있어야 합니다.');
        return Promise.all(
          files.map(function (entry) {
            var file = typeof entry === 'string' ? entry : entry && entry.file;
            if (!file) throw new Error('manifest.json에 유효하지 않은 파일 항목이 있습니다.');
            return fetch('./data/' + file, { cache: 'no-store' }).then(function (res) {
              if (!res.ok) throw new Error(file + ' 로드 실패 (' + res.status + ')');
              return res.json();
            });
          }),
        );
      })
      .then(function (categories) {
        normalizeData(categories);
        state.loading = false;
        state.error = '';
        render();
      })
      .catch(function (err) {
        state.loading = false;
        state.error =
          window.location.protocol === 'file:'
            ? '로컬 파일(file://)로 직접 열면 브라우저 보안 정책으로 JSON을 읽을 수 없습니다. Vite 개발 서버나 VS Code Live Server(http://)로 열어주세요.'
            : String(err && err.message ? err.message : err);
        render();
      });
  }

  loadData();
})();
