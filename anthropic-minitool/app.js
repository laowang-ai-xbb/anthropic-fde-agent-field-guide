/* --- 顶部避让（官方 §3.11 getWindowInfo）：胶囊/按钮矩形 + 安全区 --- */
  (function(){
    'use strict';
    var STYLE_ID = 'xhs-window-avoid-style';
    var CSS = '#topbar{top:var(--xhs-top,0px)!important}'
            + '.appbar{top:calc(var(--xhs-top,0px) + 4px)!important}'
            + '.sidebar{padding-top:var(--xhs-top,0px)!important}'
            + '.main{padding-top:calc(70px + var(--xhs-top,0px))!important}';
    function ensureStyle(){
      if(document.getElementById(STYLE_ID)) return;
      var st = document.createElement('style');
      st.id = STYLE_ID;
      st.appendChild(document.createTextNode(CSS));
      (document.head || document.documentElement).appendChild(st);
    }
    function visibleRect(r){ return r && Number(r.width) > 0 && Number(r.height) > 0 }
    function computeTop(info){
      if(!info) return null;
      var mb = info.menuButtons || {};
      var rects = visibleRect(mb.capsule) ? [mb.capsule]
                : [mb.back, mb.me, mb.share].filter(visibleRect);
      var top = Math.max(0, Number((info.safeArea || {}).top) || 0);
      for(var i = 0; i < rects.length; i++) top = Math.max(top, Number(rects[i].bottom) || 0);
      return top > 0 ? top + 8 : 0;
    }
    function apply(info){
      var top = computeTop(info);
      if(top !== null) document.documentElement.style.setProperty('--xhs-top', Math.round(top) + 'px');
    }
    function start(){
      ensureStyle();
      var xhs = window.xhs || {}, mini = xhs.miniTool;
      var env = (xhs.launchOptions || {}).miniToolEnv || {};
      if(env.windowInfo) apply(env.windowInfo);   /* 启动快照：先保首帧 */
      if(!mini || typeof mini.getWindowInfo !== 'function') return;  /* 非容器/低版本安全降级 */
      function onRes(res){ apply(res) }
      function call(){
        try{
          /* 官方 §3.1：传 success/fail 回调时用 options 对象；同时兜底 Promise 形态 */
          var ret = mini.getWindowInfo({ success: onRes, fail: function(){} });
          if(ret && typeof ret.then === 'function') ret.then(onRes).catch(function(){});
        }catch(e){}
      }
      call();
      window.addEventListener('resize', call);
      window.addEventListener('orientationchange', call);
      document.addEventListener('visibilitychange', function(){ if(!document.hidden) call() });
      if(document.readyState === 'complete') setTimeout(call, 200);
      else window.addEventListener('load', function(){ setTimeout(call, 200) });
    }
    /* 顶部避让必须最先执行：不依赖 DOMContentLoaded，也不依赖后续任何脚本。 */
    start();
  })();
;
/* ===== 无障碍树 & 读屏支持 =====
   - window.__a11ySay(msg)：向 aria-live 区播报，读屏用户可听到；AI 代理也可读取该节点取最新状态
   - 动态状态全部同步 aria 属性：目录开关 aria-expanded、收藏 aria-pressed、自测选项 aria-pressed、
     字号/主题 aria-pressed、抽屉 focus 圈闭（Tab 不跑出目录）、测试题 fieldset 化语义 */
(function(){
  'use strict';
  function $(s,r){return (r||document).querySelector(s)}
  function $$(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}

  /* --- live 播报器 --- */
  var live=$('#a11yLive');
  function say(msg){
    if(!live)return;
    live.textContent='';
    setTimeout(function(){live.textContent=msg},30);
  }
  window.__a11ySay=say;

  /* --- 目录抽屉：aria-expanded + focus 圈闭 + Esc 关闭 --- */
  var sidebar=$('.sidebar'),scrim=$('#scrim');
  var menuBtns=$$('[data-act="menu"]');
  function drawerOpen(){return !!(sidebar&&sidebar.classList&&sidebar.classList.contains('open'))}
  function syncMenuState(){
    menuBtns.forEach(function(b){
      b.setAttribute('aria-expanded',drawerOpen()?'true':'false');
      b.setAttribute('aria-controls','sidebarNav');
    });
    if(sidebar)sidebar.setAttribute('aria-hidden',drawerOpen()?'false':'true');
  }
  if(sidebar&&!sidebar.id){sidebar.id='sidebarNav'}
  var _origOpen=window.openDrawer,_origClose=window.closeDrawer;
  document.addEventListener('click',function(){
    /* classList 变化由原逻辑驱动，这里在下一帧同步 aria 状态 */
    setTimeout(syncMenuState,0);
  },true);
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'&&drawerOpen()){
      var c=$('.drawer-close',sidebar);if(c)c.click();
      var m=$('[data-act="menu"]');if(m)m.focus();
    }
    if(e.key==='Tab'&&drawerOpen()&&sidebar){
      /* focus trap：Tab 循环留在抽屉内 */
      var focusables=$$('button, a[href], [tabindex]:not([tabindex="-1"])',sidebar)
        .filter(function(el){return el.offsetParent!==null});
      if(!focusables.length)return;
      var first=focusables[0],last=focusables[focusables.length-1];
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
    }
  });
  setTimeout(syncMenuState,0);

  /* --- 收藏按钮：aria-pressed 同步 --- */
  var _origRenderBtns=null;
  function syncFavPressed(){
    $$('.fav-btn').forEach(function(b){
      b.setAttribute('aria-pressed',b.classList.contains('on')?'true':'false');
      if(!b.getAttribute('aria-label'))b.setAttribute('aria-label','收藏本课');
    });
  }
  var _mo=new MutationObserver(function(){syncFavPressed()});
  function watchFavs(){
    $$('.lesson-head .fav-btn').forEach(function(b){
      if(!b || !b.dataset || !b.classList) return;if(b.dataset.a11yWatch)return;b.dataset.a11yWatch='1';_mo.observe(b,{attributes:true,attributeFilter:['class']});
    });
    syncFavPressed();
  }
  setInterval(watchFavs,3000);setTimeout(watchFavs,800);

  /* --- 自测选项：为读屏补题面语境（aria-label=题干+选项） --- */
  function labelQuiz(){
    $$('.quiz').forEach(function(q){
      var qn=$('.quiz-n',q),qtxt=qn?qn.nextSibling:null;
      var stem=qtxt&&qtxt.textContent?qtxt.textContent.trim():'';
      if(!stem){var qEl=$('.quiz-q',q);stem=qEl&&qEl.textContent?qEl.textContent.replace(/^自测\s*\d+\s*/,'').trim():''}
      $$('.q-opt',q).forEach(function(o){
        o.setAttribute('aria-label',stem.slice(0,60)+'。选项 '+o.textContent.trim());
      });
    });
  }
  setTimeout(labelQuiz,800);

  /* --- 考试区：题目切换播报 --- */
  var examQ=$('#examQ');
  if(examQ){
    var _lastQ='';
    var _examObs=new MutationObserver(function(){
      var t=$('.eq-q',examQ);
      if(t&&t.textContent!==_lastQ){
        _lastQ=t.textContent;
        say(t.textContent.replace(/\s+/g,' ').slice(0,80));
      }
    });
    if(typeof examQ.observe==='function' && examQ.nodeType===1){_examObs.observe(examQ,{childList:true,subtree:true})}
  }

  /* --- 成绩/结课/金卡：出现即播报 --- */
  ['scorecard','egg','goldCard','certActions'].forEach(function(id){
    var el=document.getElementById(id);
    if(!el)return;
    var _scoreObs=new MutationObserver(function(){
      if(id==='scorecard'&&el.classList.contains('show')){
        say('成绩已出：'+($('#scoreNum')?$('#scoreNum').textContent:'')+'，'+($('.cert-beat',el)?$('.cert-beat',el).textContent:''));
      }else if(id!=='scorecard'&&!el.hidden){
        say(id==='egg'?'恭喜，结课认证已达成':id==='goldCard'?'满分金卡已达成':'证书操作按钮已出现');
      }
    });
    if(el && el.nodeType===1){_scoreObs.observe(el,{attributes:true,attributeFilter:['hidden','class']})}
  });

  /* --- 术语气泡：弹出时播报解释 --- */
  document.addEventListener('click',function(e){
    var t=e.target.closest?e.target.closest('.term-link'):null;
    if(!t)return;
    var sec=t.closest('section.lesson');
    if(!sec||!/^c\d+$/.test(sec.id||''))return;
    if(t.closest('.quiz'))return;
    setTimeout(function(){
      var pop=$('#termPop');
      if(pop&&pop.classList.contains('show'))say(pop.textContent.replace(/\s+/g,' ').slice(0,120));
    },50);
  });

  /* --- toast 同步播报 --- */
  var _toastEl=null,_lastToast='';
  setInterval(function(){
    if(!_toastEl)_toastEl=$('#toast');
    if(_toastEl&&_toastEl.textContent&&_toastEl.textContent!==_lastToast&&_toastEl.style.opacity!=='0'){
      _lastToast=_toastEl.textContent;say(_lastToast);
    }
  },600);
})();
;
(function(){
  'use strict';
  var html=document.documentElement;
  function $(s,r){return (r||document).querySelector(s)}
  function $$(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}
  var sidebar=$('.sidebar'),scrim=$('#scrim');

  function closeDrawer(){if(sidebar)sidebar.classList.remove('open');if(scrim)scrim.classList.remove('show')}
  function openDrawer(){if(sidebar)sidebar.classList.add('open');if(scrim)scrim.classList.add('show')}

  var _tick=false;
  var _lp=null;
  function lessonPos(){
    if(_lp)return _lp;
    _lp=$$('.lesson[id]').map(function(s){return {id:s.id,top:s.offsetTop}});
    _lp.sort(function(a,b){return a.top-b.top});
    return _lp;
  }
  window.addEventListener('resize',function(){_lp=null},{passive:true});
  function onScroll(){
    if(_tick)return;_tick=true;
    requestAnimationFrame(function(){_tick=false;onScrollNow()});
  }
  function onScrollNow(){
    var h=html.scrollHeight-window.innerHeight;
    var p=h>0?Math.max(0,Math.min(100,window.scrollY/h*100)):0;
    var bar=$('#progress');if(bar)bar.style.width=p+'%';
    var pct=$('#pct');if(pct)pct.textContent=Math.round(p)+'%';
    var y=window.scrollY+150,cur='hero';
    var arr=lessonPos();
    for(var i=0;i<arr.length;i++){if(arr[i].top<=y)cur=arr[i].id;else break}
    $$('.sidebar a').forEach(function(a){a.classList.toggle('active',a.getAttribute('href')==='#'+cur)});
    var title=$('#appbarTitle');
    if(title){var lb=$('.sidebar a.active .lbl');title.textContent=lb?lb.textContent:'Anthropic FDE教你在大厂落地 AI 智能体'}
    var top=$('#toTop');if(top)top.classList.toggle('show',window.scrollY>600);
    var fab=$('#noteFab');if(fab)fab.classList.toggle('show',window.scrollY>600);
  }
  window.addEventListener('scroll',onScroll,{passive:true});

  function lessonIds(){return $$('.sidebar a[href^="#c"]').map(function(a){return a.getAttribute('href').slice(1)})}
  function currentIndex(){
    var ids=lessonIds(),act=$('.sidebar a.active');
    var id=act?act.getAttribute('href').slice(1):'hero';
    return ids.indexOf(id);
  }
  function goLesson(delta){
    var ids=lessonIds();if(!ids.length)return;
    var i=currentIndex();
    var n=i<0?(delta>0?0:ids.length-1):Math.max(0,Math.min(ids.length-1,i+delta));
    location.hash='#'+ids[n];closeDrawer();
  }

  var fsSteps=[1,1.12,1.24],fsIdx=0;
  function cycleFont(){
    fsIdx=(fsIdx+1)%fsSteps.length;
    html.style.fontSize=(16*fsSteps[fsIdx])+'px';
    var b=$('[data-act="font"]');if(b)b.textContent=fsIdx===2?'A-':'A+';
  }
  function toggleTheme(){
    var d=html.getAttribute('data-theme')==='dark'?'light':'dark';
    html.setAttribute('data-theme',d);
  }

  document.addEventListener('click',function(e){
    var t=e.target;
    while(t&&t!==document&&!t.getAttribute){t=t.parentNode}
    if(!t||t===document)return;
    var act=t.getAttribute('data-act');
    if(!act){
      var a=t.closest?t.closest('a[href^="#"]'):null;
      if(a){closeDrawer()}
      return;
    }
    if(act==='menu'){openDrawer();return}
    if(act==='favs'){openDrawer();var fl=$('#favList');if(fl)setTimeout(function(){if(fl.scrollIntoView)fl.scrollIntoView({block:'start'})},80);return}
    if(act==='close'){closeDrawer();return}
    if(act==='prev'){goLesson(-1);return}
    if(act==='next'){goLesson(1);return}
    if(act==='top'){window.scrollTo(0,0);closeDrawer();return}
    if(act==='h1fun'){
      var h1=$('#heroH1');if(!h1)return;
      var orig=h1.getAttribute('data-origin');
      if(!orig){orig=h1.textContent.trim();h1.setAttribute('data-origin',orig)}
      var near='你距离Anthropic团队更近了';
      var on=h1.getAttribute('data-mode')==='1';
      if(on){h1.setAttribute('data-mode','0');h1.classList.remove('mode-near');h1.textContent=orig;}
      else{h1.setAttribute('data-mode','1');h1.classList.add('mode-near');h1.textContent=near;}
      return;
    }
    if(act==='font'){cycleFont();return}
    if(act==='theme'){toggleTheme();return}
  });
  onScroll();
}());



/* ===== 断点续读 + 自测（追加到 app.js / 内联脚本末尾） ===== */
/* 全站统一课程名解析器：任何 section id → 面向用户的课名（与目录完全一致） */
window.__lessonName=function(id){
  var a=document.querySelector('.sidebar a[href="#'+id+'"] .lbl');
  if(a)return a.textContent.trim();
  /* 兜底（理论上到不了）：直接读课头 */
  var sec=document.getElementById(id);
  if(sec){
    var num=sec.querySelector('.lesson-num'),h=sec.querySelector('h2');
    if(sec.id==='examroom'){
      /* 答题界面：跟随当前考试名 */
      var et=document.getElementById('examTitle');
      if(et)return et.textContent.trim();
    }
    if(num&&h)return num.textContent.trim()+' '+h.childNodes[0].textContent.trim();
    if(h)return h.textContent.trim();
  }
  return null;
};
(function(){
  'use strict';
  var KEY='aiagent_tutorial_progress_v1';
  function $(s,r){return (r||document).querySelector(s)}
  function $$(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}
  /* 容器 Storage 适配：等待远端时也保留本地新写入，ready 后统一合并重放。 */
  var QUIZ_TOTAL=$$('.quiz').length;
  var LAST_Q=$$('.quiz').reduce(function(m,b){return Math.max(m,Number(b.getAttribute('data-quiz'))||0)},0);
  var LEGACY_CORRECT=[1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1];
  var _mem={},storageReady=false,localDirty=false,pendingAnswers={},pendingReset=false;
  function normalize(o){
    var out={answers:{},pos:0,lesson:'c0',ts:0};
    if(!o||typeof o!=='object'||Array.isArray(o))return out;
    if(o.answers&&typeof o.answers==='object'&&!Array.isArray(o.answers)){
      Object.keys(o.answers).forEach(function(q){
        if(!/^(0|[1-9]\d*)$/.test(q))return;
        var v=o.answers[q],box=$('.quiz[data-quiz="'+q+'"]');
        if(box&&(v===true||v===false||v===1||v===0))out.answers[q]=(v===true||v===1);
      })
    }
    var pos=Number(o.pos),ts=Number(o.ts);
    if(isFinite(pos)&&pos>=0&&pos<=10000000)out.pos=pos;
    if(isFinite(ts)&&ts>=0&&ts<=9999999999999)out.ts=ts;
    if(typeof o.lesson==='string'&&$$('.lesson[id]').some(function(s){return s.id===o.lesson}))out.lesson=o.lesson;
    return out;
  }
  function correctFor(box,q){
    var raw=box.getAttribute('data-correct');
    var n=raw===null?LEGACY_CORRECT[q]:Number(raw);
    return Number.isInteger(n)&&n>=0&&n<$$('.q-opt',box).length?n:-1;
  }
  function read(){
    try{var r=localStorage.getItem(KEY);if(r)return normalize(JSON.parse(r))}catch(e){}
    return normalize(_mem[KEY]||{});
  }
  function replayAnswers(d){
    answers={};
    $$('.quiz').forEach(function(box){
      box.removeAttribute('data-done');
      $$('.q-opt',box).forEach(function(o){o.disabled=false;o.classList.remove('right','wrong')});
      var x=$('[data-exp]',box);if(x)x.hidden=true;
    });
    Object.keys(d.answers).forEach(function(q){
      var qn=Number(q),box=$('.quiz[data-quiz="'+q+'"]');
      if(!box)return;
      var correct=correctFor(box,qn),opts=$$('.q-opt',box);
      opts.forEach(function(o,idx){if(idx===correct)o.classList.add('right');o.disabled=true});
      box.setAttribute('data-done',d.answers[q]?'1':'0');
      var exp=$('[data-exp="'+qn+'"]',box);if(exp)exp.hidden=false;
      answers[qn]=d.answers[q];
    });
    updateScore();
    var egg=$('#egg');if(egg)egg.hidden=!d.answers[LAST_Q];
  }
  function mergeProgress(remote,local){
    var hasRemote=!!(remote&&typeof remote==='object'&&!Array.isArray(remote)&&remote.answers&&typeof remote.answers==='object'&&!Array.isArray(remote.answers));
    var r=normalize(remote),l=normalize(local),out=normalize(hasRemote?r:l);
    if(hasRemote){
      if(pendingReset)out.answers={};
      Object.keys(pendingAnswers).forEach(function(q){out.answers[q]=pendingAnswers[q]});
      if(localDirty){out.pos=l.pos;out.lesson=l.lesson;out.ts=l.ts}
    }
    return out;
  }
  function write(o,hydrating){
    state=normalize(o);_mem[KEY]=state;
    if(!storageReady&&!hydrating)localDirty=true;
    if(window.__cstore){window.__cstore.set(KEY,state)}
    else{try{localStorage.setItem(KEY,JSON.stringify(state))}catch(e){}}
  }
  function hydrateProgress(){
    if(!window.__cstore)return;
    window.__cstore.get(KEY,function(remote){
      var merged=mergeProgress(remote,state);
      replayAnswers(merged);write(merged,true);
      pendingAnswers={};pendingReset=false;localDirty=false;storageReady=true;
      showResume();
    })
  }
  var state=read(),timer=null,answers={};
  document.addEventListener('cstore-ready',hydrateProgress);
  if(window.__cstore)hydrateProgress();

  function lessonNow(){
    var y=window.scrollY+150,cur='c0';
    $$('.lesson[id]').forEach(function(s){if(s.offsetTop<=y)cur=s.id});
    return cur;
  }
  function save(){
    state.pos=window.scrollY; state.lesson=lessonNow(); state.ts=Date.now();
    write(state);
  }
  window.addEventListener('scroll',function(){
    if(timer)clearTimeout(timer);
    timer=setTimeout(save,400);
  },{passive:true});

  var bar=$('#resumeBar');
  function showResume(){
    if(!bar||!state.pos||state.pos<300)return;
    var t=$('#resumeText');
    if(t){
      var name=window.__lessonName(state.lesson||'c0');
      var time=state.ts?new Date(state.ts).toLocaleDateString('zh-CN'):'';
      t.textContent=name?('上次读到「'+name+'」 · '+time+'，要接着看吗？')
                        :('上次读到 '+time+'，要接着看吗？');
    }
    bar.classList.add('show');
  }
  setTimeout(showResume,600);

  /* 自测：答案和完成阈值均来自实际 DOM，避免不同课程共用固定题数。 */
  $$('.q-opt').forEach(function(b){
    b.addEventListener('click',function(){
      var q=Number(b.getAttribute('data-q')),i=Number(b.getAttribute('data-i'));
      var box=b.closest('.quiz');if(!box||box.getAttribute('data-done'))return;
      var correct=correctFor(box,q);if(correct<0)return;
      var opts=$$('.q-opt',box);
      opts.forEach(function(o,idx){
        if(idx===correct)o.classList.add('right');
        else if(idx===i)o.classList.add('wrong');
        o.disabled=true;
      });
      box.setAttribute('data-done',i===correct?'1':'0');
      var exp=$('[data-exp="'+q+'"]',box);if(exp)exp.hidden=false;
      answers[q]=i===correct;
      if(q===LAST_Q&&i===correct){var egg=$('#egg');if(egg)egg.hidden=false}
      if(window.__buzz)window.__buzz(i===correct?'light':'medium');
      state.answers[q]=i===correct;
      if(!storageReady)pendingAnswers[q]=i===correct;
      write(state);updateScore(true);
    });
  });
  function updateScore(live){
    var card=$('#scorecard');if(!card||!QUIZ_TOTAL)return;
    var done=Object.keys(answers).length,right=0;
    for(var k in answers){if(answers[k])right++}
    if(done<QUIZ_TOTAL){
      card.classList.remove('show');
      var ca0=$('#certActions');if(ca0)ca0.hidden=true;
      var gold0=$('#goldCard');if(gold0)gold0.hidden=true;
      return;
    }
    var firstShow=!card.classList.contains('show');
    card.classList.add('show');
    if(window.__showCertActions)window.__showCertActions(right,QUIZ_TOTAL);
    if(live&&firstShow&&right<QUIZ_TOTAL&&window.__buzz)window.__buzz('medium');
    var num=$('#scoreNum'),msg=$('#scoreMsg');
    if(num)num.textContent=right+'/'+QUIZ_TOTAL;
    if(msg){
      if(right>=Math.ceil(QUIZ_TOTAL*.9))msg.textContent='🏆 优秀！你已经掌握了可靠智能体的核心框架。';
      else if(right>=Math.ceil(QUIZ_TOTAL*.7))msg.textContent='👍 不错！主要概念都通了，个别点可以回看对应课程。';
      else if(right>=Math.ceil(QUIZ_TOTAL*.4))msg.textContent='📚 入门了！建议把错题对应的课程再读一遍。';
      else msg.textContent='🌱 别急，先通读一遍再来测，进步会很快。';
    }
  }
  /* 恢复已答题状态；延后一次让证书和金卡包装器完成安装。 */
  replayAnswers(state);
  setTimeout(function(){updateScore()},0);

  document.addEventListener('click',function(e){
    var t=e.target;if(!t||!t.getAttribute)return;
    var a=t.getAttribute('data-act');
    if(a==='resume-go'){
      window.scrollTo(0,state.pos||0);bar.classList.remove('show');
    }else if(a==='resume-close'){
      bar.classList.remove('show');state.pos=0;write(state);
    }else if(a==='retest'){
      $$('.quiz').forEach(function(b){b.removeAttribute('data-done');$$('.q-opt',b).forEach(function(o){o.disabled=false;o.classList.remove('right','wrong')});var x=$('[data-exp]',b);if(x)x.hidden=true});
      answers={};state.answers={};
      if(!storageReady){pendingReset=true;pendingAnswers={}}
      write(state);updateScore();
      var sc=$('#scorecard');if(sc)sc.classList.remove('show');
      var ca=$('#certActions');if(ca)ca.hidden=true;var egg=$('#egg');if(egg)egg.hidden=true;window.scrollTo(0,0);
    }
  });
}());
var NOTE_COVER_IMG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

/* ===== 图解分享 + 证书三出口 + 记笔记（小红书容器 API，浏览器内安全降级）===== */
(function(){
  'use strict';
  function $(s){return document.querySelector(s)}
  function xhs(){return (typeof window!=='undefined'&&window.xhs&&window.xhs.miniTool)?window.xhs.miniTool:null}
  function toast(msg){
    var t=$('#toast');if(!t){t=document.createElement('div');t.id='toast';
      t.style.cssText='position:fixed;left:50%;bottom:calc(120px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);background:rgba(27,32,56,.92);color:#fff;font-size:.78rem;padding:10px 16px;border-radius:10px;z-index:999;max-width:80vw;text-align:center';
      document.body.appendChild(t)}
    t.textContent=msg;t.style.opacity='1';t.style.display='block';
    clearTimeout(t._tm);t._tm=setTimeout(function(){t.style.opacity='0'},2200)
  }
  /* 场景检测：小红书容器 vs 浏览器（全局唯一判定入口） */
  function inXHS(){return !!(xhs()&&typeof xhs().postNote==='function')}
  /* 用图所在 DOM 截图：优先 html2canvas 思路不可用（无网络），改用 SVG 序列化 */
  function serializeFig(figEl){
    var svg=figEl.querySelector('svg');if(!svg)return null;
    var cap=figEl.parentElement?figEl.parentElement.querySelector('.cap'):null;
    var clone=svg.cloneNode(true);
    var vb=(svg.getAttribute('viewBox')||'0 0 760 420').split(/\s+/).map(Number);
    var W=vb[2]||760,H=vb[3]||420;
    clone.setAttribute('width',W);clone.setAttribute('height',H);
    var bg=getComputedStyle(document.body).getPropertyValue('background-color')||'#f5f6fa';
    var capText=cap?cap.textContent.trim():'Anthropic FDE教你在大厂落地 AI 智能体';
    var svgStr=new XMLSerializer().serializeToString(clone);
    var html='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+(H+88)+'">'+
      '<rect width="100%" height="100%" fill="'+(bg.trim()||'#fff')+'"/>'+
      '<foreignObject x="0" y="'+(H+18)+'" width="'+W+'" height="60">'+
      '<div xmlns="http://www.w3.org/1999/xhtml" style="font:700 20px/1.5 -apple-system,system-ui,sans-serif;color:#5C5A55;text-align:center;padding:0 30px">'+capText+'</div>'+
      '</foreignObject><g>'+svgStr.replace(/<svg[^>]*>|<\/svg>/g,'')+'</g></svg>';
    return {svg:html,w:W,h:H+88}
  }
  function figToCanvas(figEl,cb){
    var info=serializeFig(figEl);
    if(!info){cb(null);return}
    var img=new Image();
    var svg64='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(info.svg);
    img.onload=function(){
      var pad=48,capH=110;
      var cv=document.createElement('canvas');
      cv.width=info.w+pad*2;cv.height=info.h+pad*2+capH;
      var ctx=cv.getContext('2d');
      ctx.fillStyle='#ffffff';ctx.fillRect(0,0,cv.width,cv.height);
      var grad=ctx.createLinearGradient(0,0,cv.width,90);
      grad.addColorStop(0,'#D97757');grad.addColorStop(.5,'#B85C3C');grad.addColorStop(1,'#D97757');
      ctx.fillStyle=grad;ctx.fillRect(0,0,cv.width,6);
      ctx.drawImage(img,pad,pad+20,info.w,info.h);
      ctx.fillStyle='#191919';ctx.font='800 26px -apple-system,system-ui,sans-serif';
      ctx.textAlign='center';
      ctx.fillText('Anthropic FDE教你在大厂落地 AI 智能体',cv.width/2,info.h+pad+20+46);
      ctx.fillStyle='#8A8780';ctx.font='600 20px -apple-system,system-ui,sans-serif';
      ctx.fillText('零基础图解 · 我正在学',cv.width/2,info.h+pad+20+78);
      cb(cv)
    };
    img.onerror=function(){cb(null)};
    img.src=svg64
  }
  function writeTemp(mini,dataUrl,cb){
    if(mini&&typeof mini.writeTempFile==='function'){
      mini.writeTempFile({data:dataUrl},function(r){cb(r&&r.filePath?r.filePath:null)})
    }else cb(null)
  }
  /* 图解分享：小红书容器内 postNote；浏览器兜底=下载 png（含精修白框） */
  function applyFigShareMode(){
    var xs=inXHS();
    document.querySelectorAll('.fig-share').forEach(function(b){
      b.classList.toggle('alt-mode',!xs);
      b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+(xs
        ?'<path d="M12 2C6.48 2 2 6.48 2 12c0 4.1 2.47 7.61 6 9.16-.08-.78-.16-1.97.03-2.82.17-.72 1.1-4.6 1.1-4.6s-.28-.56-.28-1.39c0-1.3.76-2.28 1.7-2.28.8 0 1.19.6 1.19 1.32 0 .8-.51 2.01-.78 3.13-.22.94.47 1.7 1.39 1.7 1.67 0 2.95-1.76 2.95-4.3 0-2.25-1.61-3.82-3.92-3.82-2.67 0-4.23 2-4.23 4.07 0 .8.31 1.67.7 2.14.08.09.09.18.07.27-.07.31-.24.98-.27 1.11-.04.18-.14.22-.33.13-1.25-.58-2.03-2.4-2.03-3.86 0-3.14 2.28-6.03 6.58-6.03 3.45 0 6.14 2.46 6.14 5.76 0 3.43-2.17 6.2-5.17 6.2-1.01 0-1.96-.53-2.29-1.15l-.62 2.37c-.22.87-.83 1.96-1.24 2.62.93.29 1.92.45 2.94.45 5.52 0 10-4.48 10-10S17.52 2 12 2z"/>'
        :'<path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z"/>')+'</svg>'+(xs?'分享':'存图');
      b.setAttribute('aria-label',xs?'分享这张图解':'下载这张图解');
    })
  }
  applyFigShareMode();
  document.addEventListener('cstore-ready',applyFigShareMode);
  document.addEventListener('click',function(e){
    var b=e.target.closest?e.target.closest('[data-figshare]'):null;
    if(!b)return;
    var n=Number(b.getAttribute('data-figshare'));
    var fig=document.querySelector('.diagram[data-fig="'+n+'"]');
    if(!fig)return;
    var mini=xhs();
    figToCanvas(fig,function(cv){
      if(!cv){toast('这张图暂时无法处理');return}
      var url=cv.toDataURL('image/png');
      if(mini&&typeof mini.postNote==='function'){
        writeTemp(mini,url,function(fp){
          var media=fp?{url:fp}:{url:url};
          mini.postNote({
            title:'Anthropic FDE教你在大厂落地 AI 智能体',
            content:'学到这里卡住了？这张图讲明白了「'+(fig.closest('figure').querySelector('.cap')||{textContent:''}).textContent.replace(/^图\s*[\d\-]+\s*/,'').slice(0,60)+'」。零基础图解课，一起学。',
            pageType:'photo_publish',
            mediaInfo:{image_resources:[media]}
          }).then(function(){toast('已为你打开发布页')}).catch(function(){toast('分享未完成，再试试')})
        })
      }else{
        /* 浏览器兜底：下载精修 png */
        var a=document.createElement('a');a.href=url;a.download='ai-agent-diagram-'+n+'.png';a.click();
        toast('已下载图解到本地')
      }
    })
  });
  /* 记笔记 FAB：仅小红书场景露出；浏览器隐藏（无对应能力，也不误导） */
  var fab=$('#noteFab');
  if(fab){
    if(!inXHS()){fab.style.display='none'}
    fab.addEventListener('click',function(){
      var mini=xhs();
      if(mini&&typeof mini.postNote==='function'){
        mini.postNote({
          title:'我的 AI 智能体学习笔记',
          content:'刚学完《Anthropic FDE教你在大厂落地 AI 智能体》，记点心得：',
          pageType:'photo_publish',
          mediaInfo:{image_resources:[{url:NOTE_COVER_IMG}]}
        }).then(function(){toast('已为你打开发布页')}).catch(function(){toast('发布未完成，再试试')})
      }
    })
  }
})();


/* ===== 每课分享：小红书容器发笔记卡片（点卡片直达本课）；浏览器复制链接+推荐语 ===== */
(function(){
  'use strict';
  function $s(s){return document.querySelector(s)}
  function mini(){return (window.xhs&&window.xhs.miniTool)?window.xhs.miniTool:null}
  function inXHS(){var m=mini();return !!(m&&typeof m.postNote==='function')}
  function toast(msg){
    var t=$s('#toast');if(!t){t=document.createElement('div');t.id='toast';
      t.style.cssText='position:fixed;left:50%;bottom:calc(120px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);background:rgba(27,32,56,.92);color:#fff;font-size:.78rem;padding:10px 16px;border-radius:10px;z-index:999;max-width:80vw;text-align:center';
      document.body.appendChild(t)}
    t.textContent=msg;t.style.opacity='1';t.style.display='block';
    clearTimeout(t._tm);t._tm=setTimeout(function(){t.style.opacity='0'},2200)
  }
  function courseName(id){return (window.__lessonName&&window.__lessonName(id))||id}
  function recText(id){
    var name=courseName(id);
    return '我在学《Anthropic FDE教你在大厂落地 AI 智能体》，这篇「'+name+'」讲得特别透：图解+白话，零基础也能看懂。推荐你也看看 → '
  }
  var ICON_SHARE='<path d="M12 2C6.48 2 2 6.48 2 12c0 4.1 2.47 7.61 6 9.16-.08-.78-.16-1.97.03-2.82.17-.72 1.1-4.6 1.1-4.6s-.28-.56-.28-1.39c0-1.3.76-2.28 1.7-2.28.8 0 1.19.6 1.19 1.32 0 .8-.51 2.01-.78 3.13-.22.94.47 1.7 1.39 1.7 1.67 0 2.95-1.76 2.95-4.3 0-2.25-1.61-3.82-3.92-3.82-2.67 0-4.23 2-4.23 4.07 0 .8.31 1.67.7 2.14.08.09.09.18.07.27-.07.31-.24.98-.27 1.11-.04.18-.14.22-.33.13-1.25-.58-2.03-2.4-2.03-3.86 0-3.14 2.28-6.03 6.58-6.03 3.45 0 6.14 2.46 6.14 5.76 0 3.43-2.17 6.2-5.17 6.2-1.01 0-1.96-.53-2.29-1.15l-.62 2.37c-.22.87-.83 1.96-1.24 2.62.93.29 1.92.45 2.94.45 5.52 0 10-4.48 10-10S17.52 2 12 2z"/>';
  var ICON_LINK='<path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z"/>';
  function applyMode(){
    var xs=inXHS();
    document.querySelectorAll('.lsn-share').forEach(function(b){
      b.classList.toggle('xhs-mode',xs);
      b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+(xs?ICON_SHARE:ICON_LINK)+'</svg>'+(xs?'分享':'分享课程');
      b.setAttribute('aria-label',xs?'分享这一课':'复制这一课的链接和推荐语');
    })
  }
  function build(){
    document.querySelectorAll('section.lesson[id]').forEach(function(sec){
      var id=sec.id;
      if(!/^c\d+$/.test(id))return;
      var head=sec.querySelector('.lesson-head');
      if(!head||head.querySelector('.lsn-share'))return;
      /* 分享按钮放进头部操作列，排在收藏按钮下方 */
      var act=head.querySelector('.head-actions');
      if(!act){act=document.createElement('div');act.className='head-actions';head.appendChild(act)}
      var fv=head.querySelector('.fav-btn');
      if(fv)act.appendChild(fv);
      var b=document.createElement('button');
      b.type='button';b.className='lsn-share';b.setAttribute('data-lsn',id);
      act.appendChild(b);
    });
    applyMode();
  }
  /* 复制三层兜底：异步 Clipboard → textarea+execCommand → 弹出手动复制框 */
  function legacyCopy(t){
    var ta=document.createElement('textarea');
    ta.value=t;ta.setAttribute('readonly','');
    ta.style.cssText='position:fixed;top:0;left:0;font-size:16px;opacity:0;pointer-events:none';
    document.body.appendChild(ta);
    var saved=[];
    try{var sel=window.getSelection&&window.getSelection();
      for(var i=0;i<sel.rangeCount;i++)saved.push(sel.getRangeAt(i))}catch(e){}
    ta.focus();ta.select();
    var ok=false;try{ok=document.execCommand('copy')}catch(e){}
    document.body.removeChild(ta);
    try{var sel2=window.getSelection&&window.getSelection();sel2.removeAllRanges();
      saved.forEach(function(r){sel2.addRange(r)})}catch(e){}
    if(!ok)throw new Error('copy failed');
  }
  function copyText(t){
    var p;
    if(navigator.clipboard&&navigator.clipboard.writeText){
      p=navigator.clipboard.writeText(t).catch(function(){legacyCopy(t)})
    }else{
      p=new Promise(function(res,rej){try{legacyCopy(t);res()}catch(e){rej(e)}})
    }
    return p.catch(function(){manualCopy(t)})
  }
  function manualCopy(t){
    /* 终极兜底：弹层展示全文，用户长按/全选手动复制 */
    var old=$('#copyFallback');if(old)old.remove();
    var m=document.createElement('div');m.id='copyFallback';
    m.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:1000;display:flex;align-items:center;justify-content:center;padding:24px';
    var box=document.createElement('div');
    box.style.cssText='background:#fff;border-radius:16px;max-width:340px;width:100%;padding:18px;box-shadow:0 12px 40px rgba(0,0,0,.25)';
    box.innerHTML='<p style="margin:0 0 10px;font-weight:800;font-size:.85rem;color:#191919">无法自动复制，请长按全选下面的文字</p>'+
      '<textarea readonly style="width:100%;height:110px;font-size:.8rem;line-height:1.6;padding:10px;border:1px solid #DCD7CB;border-radius:10px;color:#191919"></textarea>'+
      '<button type="button" style="margin-top:12px;width:100%;border:none;background:#B85C3C;color:#fff;font-weight:800;font-size:.8rem;padding:10px;border-radius:999px">关闭</button>';
    m.appendChild(box);document.body.appendChild(m);
    var ta2=box.querySelector('textarea');ta2.value=t;
    setTimeout(function(){ta2.focus();ta2.select()},80);
    box.querySelector('button').addEventListener('click',function(){m.remove()});
    m.addEventListener('click',function(e){if(e.target===m)m.remove()});
    throw new Error('manual copy shown');
  }
  document.addEventListener('click',function(e){
    var b=e.target.closest?e.target.closest('[data-lsn]'):null;
    if(!b)return;
    var id=b.getAttribute('data-lsn');
    var m=mini();
    if(inXHS()&&m){
      m.postNote({
        title:'看懂大厂落地 AI · '+courseName(id),
        content:recText(id),
        pageType:'photo_publish',
        mediaInfo:{image_resources:[{url:NOTE_COVER_IMG}]},
        miniToolSnapshotInfo:JSON.stringify({page:'lesson',lesson:id})
      }).then(function(){toast('已为你打开发布页，读者点卡片直达这一课')}).catch(function(){toast('分享未完成，再试试')})
    }else{
      var link=location.href.split('#')[0]+'#'+id;
      copyText(recText(id)+link)
        .then(function(){toast('课程链接和推荐语已复制，发给朋友即可直达这一课')})
        .catch(function(){/* 已弹出手动复制框，不再重复提示 */})
    }
  });
  /* 分享落地：?lesson=c5 直达对应课程 */
  function deepLink(){
    try{
      var q=new URLSearchParams(location.search);
      var id=q.get('lesson')||q.get('l');
      if(id&&/^c\d+$/.test(id)&&document.getElementById(id)){
        setTimeout(function(){
          var el=document.getElementById(id);
          if(el&&el.scrollIntoView)el.scrollIntoView({block:'start'});
          toast('已直达「'+courseName(id)+'」')
        },400);
      }
    }catch(e){}
  }
  build();
  deepLink();
  document.addEventListener('cstore-ready',applyMode);
})();

/* ===== 段位证书：Canvas 绘制（Anthropic 设计语言）+ 三出口 ===== */
(function(){
  'use strict';
  function $(s){return document.querySelector(s)}
  function xhsMini(){return (window.xhs&&window.xhs.miniTool)?window.xhs.miniTool:null}
  function toast(msg){
    var t=$('#toast');if(!t){t=document.createElement('div');t.id='toast';
      t.style.cssText='position:fixed;left:50%;bottom:calc(120px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);background:rgba(27,32,56,.92);color:#fff;font-size:.78rem;padding:10px 16px;border-radius:10px;z-index:999;max-width:80vw;text-align:center';
      document.body.appendChild(t)}
    t.textContent=msg;clearTimeout(t._tm);t._tm=setTimeout(function(){t.style.opacity='0'},2400)
  }
  var GRADES=[
    {min:0, name:'入门学徒', sub:'Agent Novice'},
    {min:12, name:'架构学徒', sub:'Agent Apprentice'},
    {min:16, name:'可靠智能体工程师', sub:'Reliable Agent Engineer'},
    {min:19, name:'FDE 预备役', sub:'FDE Ready'}
  ];
  function gradeOf(right){var g=GRADES[0];for(var i=0;i<GRADES.length;i++){if(right>=GRADES[i].min)g=GRADES[i]}return g}

  function drawCert(right,total,kind){
    var K=kind||'score';
    var W=900,H=1272; /* 3:4 */
    var cv=document.createElement('canvas');cv.width=W;cv.height=H;
    var ctx=cv.getContext('2d');
    /* 背景：纯净白 + 细网格 */
    ctx.fillStyle='#ffffff';ctx.fillRect(0,0,W,H);
    ctx.strokeStyle='rgba(217,119,87,.08)';ctx.lineWidth=1;
    for(var x=60;x<W;x+=60){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke()}
    for(var y=60;y<H;y+=60){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke()}
    /* 顶部单色细条 */
    ctx.fillStyle='#D97757';ctx.fillRect(0,0,W,10)
    /* 边框 */
    ctx.strokeStyle='#DCD7CB';ctx.lineWidth=2;ctx.strokeRect(28,28,W-56,H-56);
    /* 认证字样 */
    ctx.textAlign='center';
    ctx.fillStyle='#5C5A55';ctx.font='700 26px -apple-system,system-ui,sans-serif';
    ctx.fillText('C E R T I F I C A T E',W/2,150);
    /* 项目名 */
    ctx.fillStyle='#191919';ctx.font='800 44px -apple-system,system-ui,sans-serif';
    ctx.fillText('Anthropic 工程师',W/2,235);
    var pg=ctx.createLinearGradient(160,0,W-160,0);
    pg.addColorStop(0,'#D97757');pg.addColorStop(.5,'#D97757');pg.addColorStop(1,'#D97757');
    ctx.fillStyle=pg;ctx.font='800 56px -apple-system,system-ui,sans-serif';
    ctx.fillText('大厂落地 AI 智能体',W/2,305);
    /* 装饰分隔线 */
    var lg=ctx.createLinearGradient(140,0,W-140,0);
    lg.addColorStop(0,'rgba(217,119,87,0)');lg.addColorStop(.5,'#D97757');lg.addColorStop(1,'rgba(217,119,87,0)');
    ctx.fillStyle=lg;ctx.fillRect(140,345,W-280,3);
    /* 主标题 */
    ctx.fillStyle='#191919';ctx.font='800 72px -apple-system,system-ui,sans-serif';
    ctx.fillText('我看懂了',W/2,470);
    ctx.fillStyle='#C8643F';ctx.font='800 88px -apple-system,system-ui,sans-serif';
    ctx.fillText('大厂怎么落地 AI',W/2,580);
    /* 分数圆环（结课卡画绿色对勾章） */
    var cx=W/2,cy=790,R=110;
    if(K==='finish'){
      ctx.fillStyle='#5E8C6A';ctx.beginPath();ctx.arc(cx,cy,R,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='#fff';ctx.lineWidth=16;ctx.lineCap='round';ctx.lineJoin='round';
      ctx.beginPath();ctx.moveTo(cx-42,cy+8);ctx.lineTo(cx-10,cy+40);ctx.lineTo(cx+46,cy-32);ctx.stroke();
    }else{
      ctx.lineWidth=18;ctx.strokeStyle='#E3DFD5';
      ctx.beginPath();ctx.arc(cx,cy,R,0,Math.PI*2);ctx.stroke();
      var pct=right/total;
      var ring=ctx.createLinearGradient(cx-R,cy-R,cx+R,cy+R);
      if(K==='gold'){ring.addColorStop(0,'#D97757');ring.addColorStop(1,'#B85C3C')}
      else{ring.addColorStop(0,'#D97757');ring.addColorStop(1,'#C8643F')}
      ctx.strokeStyle=ring;ctx.lineCap='round';
      ctx.beginPath();ctx.arc(cx,cy,R,-Math.PI/2,-Math.PI/2+Math.PI*2*pct);ctx.stroke();
      ctx.fillStyle='#191919';ctx.font='800 64px -apple-system,system-ui,sans-serif';
      ctx.fillText(right+'/'+total,cx,cy+10);
      ctx.fillStyle='#8A8780';ctx.font='600 22px -apple-system,system-ui,sans-serif';
      ctx.fillText('全书自测成绩',cx,cy+52);
    }
    /* 段位 */
    var g=K==='finish'?{name:'结课认证',sub:'Course Completed'}:gradeOf(right);
    ctx.fillStyle='#191919';ctx.font='800 46px -apple-system,system-ui,sans-serif';
    ctx.fillText(g.name,W/2,985);
    ctx.fillStyle='#8A8780';ctx.font='600 24px -apple-system,system-ui,sans-serif';
    ctx.fillText(g.sub,W/2,1024);
    /* 超越感金句 pill */
    var BEAT={finish:'AI 时代，你已超越 98% 的人',score:'AI 时代，你已超越 99% 的人',gold:'AI 时代，你已超越 99.9% 的人'}[K]||'AI 时代，你已超越 99% 的人';
    ctx.font='800 27px -apple-system,system-ui,sans-serif';
    var bw=ctx.measureText(BEAT).width+96;
    var pillFill=K==='gold'?'#fff6dd':(K==='finish'?'#EEF3EC':'#FBEDE6');
    var pillLine=K==='gold'?'#f4c95d':(K==='finish'?'#ceead6':'#F0D9CC');
    var pillText=K==='gold'?'#b8860b':(K==='finish'?'#188038':'#B85C3C');
    ctx.fillStyle=pillFill;
    if(ctx.roundRect){ctx.beginPath();ctx.roundRect(W/2-bw/2,1044,bw,58,29);ctx.fill();ctx.strokeStyle=pillLine;ctx.lineWidth=2;ctx.stroke()}
    else{ctx.fillRect(W/2-bw/2,1044,bw,58);ctx.strokeStyle=pillLine;ctx.lineWidth=2;ctx.strokeRect(W/2-bw/2,1044,bw,58)}
    ctx.fillStyle=pillText;ctx.fillText(BEAT,W/2,1082);
    /* 日期 */
    var d=new Date();
    var ds=d.getFullYear()+' 年 '+(d.getMonth()+1)+' 月 '+d.getDate()+' 日';
    ctx.fillStyle='#5C5A55';ctx.font='600 24px -apple-system,system-ui,sans-serif';
    ctx.fillText(ds,W/2,1128);
    /* 底部品牌署名条 */
    ctx.fillStyle='#F7F5F0';
    if(ctx.roundRect){
      ctx.beginPath();ctx.roundRect(70,1150,W-140,70,20);ctx.fill();
      ctx.strokeStyle='#E3DFD5';ctx.lineWidth=2;ctx.stroke()
    }else{
      ctx.fillRect(70,1150,W-140,70);
      ctx.strokeStyle='#E3DFD5';ctx.lineWidth=2;ctx.strokeRect(70,1150,W-140,70)
    }
    ctx.fillStyle='#D97757';ctx.font='800 20px -apple-system,system-ui,sans-serif';
    ctx.fillStyle='#C8643F';
    ctx.fillStyle='#D9A441';
    ctx.fillStyle='#5E8C6A';
    ctx.fillStyle='#191919';ctx.font='700 24px -apple-system,system-ui,sans-serif';
    ctx.fillText('小红书 @老王AI瞎bb · GitHub @laowang-ai-xbb',W/2+25,1180);
    ctx.fillStyle='#8A8780';ctx.font='600 19px -apple-system,system-ui,sans-serif';
    ctx.fillText('Anthropic FDE 团队实战手册中文图解版 · 已在 GitHub 开源',W/2+25,1208);
    return cv
  }

  var lastCert={right:0,total:document.querySelectorAll('.quiz').length||19};
  function showCertActions(right,total){
    lastCert={right:right,total:total};
    var bar=$('#certActions');if(bar)bar.hidden=false;
    /* 预生成相册 filePath，使写入调用能留在 click 手势回调第一层 */
    try{precacheCertFilePath(drawCert(right,total),xhsMini())}catch(e){}
    /* 场景化：晒成绩单/评论区打卡是小红书专属能力（发笔记/评论），容器内才露出；
       非小红书场景没有"晒"的通道，只保留保存证书，避免两个按钮都只会下载图 */
    var xs=!!(xhsMini()&&typeof xhsMini().postNote==='function');
    var note=$('#caNote'),com=$('#caComment');
    if(note)note.hidden=!xs;
    if(com)com.hidden=!xs;
  }

  /* 小红书安全规范 JS-MEDIA-001：相册写入调用须位于 click/tap 手势回调内。
     下面只做「画布 → filePath」的异步预取与浏览器兜底，不含任何相册写入调用。 */
  var _certFp=null;
  function precacheCertFilePath(cv,mini){
    var url=cv.toDataURL('image/png');
    if(mini&&typeof mini.writeTempFile==='function'){
      mini.writeTempFile({data:url},function(r){_certFp=r&&r.filePath?r.filePath:url})
    }else _certFp=url
  }
  function browserSave(cv){
    var a=document.createElement('a');a.href=cv.toDataURL('image/png');a.download='ai-agent-certificate.png';a.click();
    toast('已保存证书（浏览器演示模式）')
  }
  function postCertNote(cv,mini){
    var url=cv.toDataURL('image/png');
    if(mini&&typeof mini.postNote==='function'){
      var send=function(fp){
        mini.postNote({
          title:'我看懂了大厂怎么落地 AI',
          content:'在《Anthropic FDE教你在大厂落地 AI 智能体》全书自测拿到 '+lastCert.right+'/'+lastCert.total+'，段位：FDE 预备役。零基础图解课，你也来试试。',
          pageType:'photo_publish',
          mediaInfo:{image_resources:[{url:fp||url}]}
        }).then(function(){toast('已为你打开发布页')}).catch(function(){toast('发布未完成，再试试')})
      };
      if(typeof mini.writeTempFile==='function'){
        mini.writeTempFile({data:url},function(r){send(r&&r.filePath?r.filePath:null)})
      }else send(null)
    }else{
      var a=document.createElement('a');a.href=cv.toDataURL('image/png');a.download='ai-agent-certificate.png';a.click();
      toast('浏览器演示模式：已下载证书图')
    }
  }
  function commentCert(cv,mini){
    if(!(mini&&typeof mini.interactionOpenApi==='function')){
      if(!inXHS()){toast('评论区打卡在小红书 App 内可用；证书图已为你下载');
        var a=document.createElement('a');a.href=cv.toDataURL('image/png');a.download='ai-agent-certificate.png';a.click();
        return}
      toast('需要小红书 9.49+ 才能评论打卡');return}
    var url=cv.toDataURL('image/png');
    var send=function(fp){
      mini.interactionOpenApi({
        payload:{
          action:'post_comment',
          content:'我用 '+lastCert.right+'/'+lastCert.total+' 学会造 AI 智能体，你也来测测',
          media_bean: fp?[{media_type:'image',cover_image_url:fp}]:undefined,
          miniToolSnapshotInfo: JSON.stringify({page:'scorecard',score:lastCert.right})
        },
        saveToAlbum:false
      }).then(function(r){toast(r&&r.routed?'评论区见！':'未完成打卡')}).catch(function(){toast('打卡未完成，再试试')})
    };
    if(typeof mini.writeTempFile==='function'){
      mini.writeTempFile({data:url},function(r){send(r&&r.filePath?r.filePath:null)})
    }else send(null)
  }

  function bindCert(){
    var note=$('#caNote'),com=$('#caComment'),alb=$('#caAlbum');
    if(!note)return;
    var get=function(){return drawCert(lastCert.right,lastCert.total)};
    note.addEventListener('click',function(){postCertNote(get(),xhsMini())});
    com.addEventListener('click',function(){commentCert(get(),xhsMini())});
    alb.addEventListener('click',function(){
      var mini=xhsMini(),cv=get(),fp;
      if(mini&&typeof mini.saveImageToPhotosAlbum==='function'){
        fp=_certFp||cv.toDataURL('image/png');
        mini.saveImageToPhotosAlbum({filePath:fp}).then(function(){toast('已保存到相册')}).catch(function(){toast('保存失败，请重试')})
      }else browserSave(cv)
    });
  }
  bindCert();

  /* ===== 三卡分享：结课卡/成绩单/满分金卡 ===== */
  var SHARE_COPY={
    finish:{title:'我的结课认证 · Anthropic FDE 落地课',content:'我看完《Anthropic FDE教你在大厂落地 AI 智能体》全部课程，拿到结课认证！AI 时代，我已超越 98% 的人。零基础图解课，你也来。'},
    score:{title:'我的成绩单 · Anthropic FDE 落地课',content:'《Anthropic FDE教你在大厂落地 AI 智能体》全书自测成绩出炉！AI 时代，我已超越 99% 的人。你也来测测。'},
    gold:{title:'满分金卡 · Anthropic FDE 落地课',content:'满分！《Anthropic FDE教你在大厂落地 AI 智能体》金卡到手，AI 时代，我已超越 99.9% 的人'}
  };
  function wt2(m,url,cb){
    if(m&&typeof m.writeTempFile==='function'){m.writeTempFile({data:url},function(r){cb(r&&r.filePath?r.filePath:null)})}
    else cb(null)
  }
  document.addEventListener('click',function(e){
    var b=e.target.closest?e.target.closest('[data-certshare]'):null;
    if(!b)return;
    var kind=b.getAttribute('data-certshare');
    var total=document.querySelectorAll('.quiz').length||lastCert.total;
    var p=kind==='finish'?{r:total,t:total}:{r:lastCert.right,t:lastCert.total};
    var cv=drawCert(p.r,p.t,kind);
    var m=xhsMini();
    var url=cv.toDataURL('image/png');
    if(m&&typeof m.postNote==='function'){
      wt2(m,url,function(fp){
        m.postNote({title:SHARE_COPY[kind].title,content:SHARE_COPY[kind].content,pageType:'photo_publish',
          mediaInfo:{image_resources:[{url:fp||url}]},
          miniToolSnapshotInfo:JSON.stringify({page:'scorecard',kind:kind})
        }).then(function(){toast('已为你打开发布页')}).catch(function(){toast('分享未完成，再试试')})
      })
    }else{
      /* 非小红书场景：引导保存图片；写入调用在本 click 回调第一层 */
      var mini=m;
      if(mini&&typeof mini.saveImageToPhotosAlbum==='function'){
        mini.saveImageToPhotosAlbum({filePath:cv.toDataURL('image/png')}).then(function(){toast('已保存到相册')}).catch(function(){toast('保存失败，请重试')})
      }else browserSave(cv)
      toast('分享图已保存到本地，快去发出去吧')
    }
  });
  window.__showCertActions=showCertActions;
})();


/* ===== 小红书容器适配层：版本/Storage/振动/避让（浏览器安全降级）===== */
(function(){
  'use strict';
  var mini = (window.xhs && window.xhs.miniTool) ? window.xhs.miniTool : null;

  /* --- 版本探测（同步优先，异步回退）--- */
  function readBV(lo){
    var env = lo && lo.miniToolEnv;
    return Number(env && env.buildVersion) || 0;
  }
  function clientVersion(bv){ return Math.floor((Number(bv)||0)/1000) }
  var _ver = clientVersion(readBV(window.xhs && window.xhs.launchOptions));
  function versionReady(){ return _ver > 0 }
  if(!versionReady() && mini && typeof mini.getLaunchOptions==='function'){
    try{
      var p = mini.getLaunchOptions();
      if(p && typeof p.then==='function'){
        p.then(function(lo){ _ver=clientVersion(readBV(lo));upgradeStorage() }).catch(function(){})
      }else if(p && typeof p.then!=='function' && p){
        /* 部分实现走回调风格 */
      }
    }catch(e){}
  }
  function atLeast(v){ return versionReady() ? _ver>=v : false }

  /* --- Storage 适配：9.46+ 容器 Storage；低版本/浏览器 localStorage --- */
  var _mem = {};
  function sSet(k,v){
    try{ localStorage.setItem(k, JSON.stringify(v)) }catch(e){}
  }
  function sGet(k){
    try{ var r = localStorage.getItem(k); return r?JSON.parse(r):null }catch(e){ return null }
  }
  var CONTAINER_STORAGE=false,storageUpgrading=false;
  function upgradeStorage(){
    if(window.__cstore||storageUpgrading||!mini||!atLeast(946)||typeof mini.setStorage!=='function'||typeof mini.getStorage!=='function')return;
    storageUpgrading=true;CONTAINER_STORAGE=true;
    window.__cstore={
      get:function(k,cb){
        try{
          mini.getStorage({key:k},function(r){
            var d=null;
            if(r&&typeof r.data==='string'&&r.data){try{d=JSON.parse(r.data)}catch(e){}}
            else if(r&&r.data&&typeof r.data==='object')d=r.data;
            cb(d)
          })
        }catch(e){cb(null)}
      },
      set:function(k,v,cb){
        try{mini.setStorage({key:k,data:JSON.stringify(v)},cb||function(){})}
        catch(e){if(cb)cb(null)}
      }
    };
    /* 进度与收藏各自读取最新本地状态、合并等待期间的写入并回写，两个 key 都完成迁移。 */
    document.dispatchEvent(new CustomEvent('cstore-ready'))
  }
  upgradeStorage();

  /* --- 振动：9.50+ vibrateShort --- */
  window.__buzz = function(kind){
    if(!mini || typeof mini.vibrateShort!=='function') return;
    if(!atLeast(950)) return;
    try{ mini.vibrateShort({type: kind==='heavy'?'heavy':(kind==='light'?'light':'medium')}) }catch(e){}
  };

})();


/* ===== 高分彩蛋（全部课内自测满分金色卡）===== */
(function(){
  'use strict';
  function $(s){return document.querySelector(s)}
  function $$(s){return Array.prototype.slice.call(document.querySelectorAll(s))}
  var TOTAL=$$('.quiz').length||19;
  function goldCard(){
    var host=$('#goldCard');
    if(host)return host;
    var d=document.createElement('div');
    d.id='goldCard';d.className='cert-card gold';d.hidden=true;
    d.innerHTML='<div class="cert-top" aria-hidden="true"></div><div class="cert-body">'+
      '<div class="cert-star" aria-hidden="true">A</div>'+
      '<div class="cert-kicker">PERFECT SCORE · 满分荣耀</div>'+
      '<h3>满分！你已经摸到 FDE 的门了</h3>'+
      '<p class="cert-name">Anthropic FDE教你在大厂落地 AI 智能体</p>'+
      '<p>'+TOTAL+' 题全对。这份图解课的所有要点，你已经一个不落地收进了脑子里。</p>'+
      '<div class="cert-beat">🏆 AI 时代，你已超越 99.9% 的人</div><br><button type="button" class="cert-share" data-certshare="gold">📤 分享满分卡</button>'+
      '<div class="cert-seal">满分 · 金卡</div></div>';
    var anchor=$('#certActions');
    if(anchor&&anchor.parentElement){anchor.parentElement.insertBefore(d,anchor.nextSibling)}
    else{document.querySelector('.main').appendChild(d)}
    return d
  }
  window.__showGold=function(right,total){
    if(right>=total){
      var c=goldCard();c.hidden=false;
      if(window.__buzz)window.__buzz('heavy');
    }else{
      var c=$('#goldCard');if(c)c.hidden=true;
    }
  };
  var _orig=window.__showCertActions;
  window.__showCertActions=function(right,total){
    if(_orig)_orig(right,total);
    window.__showGold(right,total)
  };
})();


/* ===== 按课收藏 ===== */
(function(){
  'use strict';
  function $(s){return document.querySelector(s)}
  function $$(s){return Array.prototype.slice.call(document.querySelectorAll(s))}
  var KEY='aiagent_tutorial_favs_v1';
  var _mem={},favStorageReady=false,pendingFavs={};
  function normalizeFavs(o){
    var out={};
    if(!o||typeof o!=='object'||Array.isArray(o))return out;
    Object.keys(o).forEach(function(id){
      var sec=/^c\d+$/.test(id)?document.getElementById(id):null;
      if(sec&&sec.classList.contains('lesson')&&typeof o[id]==='string')out[id]=o[id].slice(0,200);
    });
    return out;
  }
  function read(){
    try{var r=localStorage.getItem(KEY);if(r)return normalizeFavs(JSON.parse(r))}catch(e){}
    return normalizeFavs(_mem[KEY]||{});
  }
  function write(o,hydrating){
    favs=normalizeFavs(o);_mem[KEY]=favs;
    if(window.__cstore){window.__cstore.set(KEY,favs)}
    else{try{localStorage.setItem(KEY,JSON.stringify(favs))}catch(e){}}
  }
  function mergeFavs(remote,local){
    var hasRemote=!!(remote&&typeof remote==='object'&&!Array.isArray(remote));
    var out=normalizeFavs(hasRemote?remote:local);
    Object.keys(pendingFavs).forEach(function(id){
      if(pendingFavs[id]===null)delete out[id];else out[id]=pendingFavs[id];
    });
    return out;
  }
  function hydrateFavs(){
    if(!window.__cstore)return;
    window.__cstore.get(KEY,function(remote){
      var merged=mergeFavs(remote,favs);
      write(merged,true);pendingFavs={};favStorageReady=true;
      renderBtns();renderList();
    })
  }
  var favs=read();
  document.addEventListener('cstore-ready',hydrateFavs);
  if(window.__cstore)hydrateFavs();

  function lessonOf(sec){return sec.closest('.lesson')}
  function labelOf(sec){
    var num=sec.querySelector('.lesson-num');
    var h=sec.querySelector('h2');
    return (num?num.textContent.trim():'')+' '+(h?h.childNodes[0].textContent.trim().slice(0,18):'')
  }
  function renderBtns(){
    $$('.lesson[id]').forEach(function(sec){
      if(!/^c\d+$/.test(sec.id))return;
      var head=sec.querySelector('.lesson-head');
      if(!head)return;
      var id=sec.id;
      var b=head.querySelector('.fav-btn');
      var on=!!favs[id];
      if(!b){
        b=document.createElement('button');
        b.type='button';b.dataset.lid=id;
        b.setAttribute('aria-label','收藏本课');
        b.addEventListener('click',function(){
          if(favs[id]){delete favs[id]}else{favs[id]=labelOf(sec)}
          if(!favStorageReady)pendingFavs[id]=favs[id]||null;
          write(favs);renderBtns();renderList();
          if(window.__buzz)window.__buzz(favs[id]?'medium':'light');
        });
        /* 收藏按钮放进头部操作列（收藏在上，分享在下） */
        var act=head.querySelector('.head-actions');
        if(!act){act=document.createElement('div');act.className='head-actions';head.appendChild(act)}
        act.insertBefore(b,act.firstChild);
      }
      var wanted='fav-btn'+(on?' on':'');
      if(b.className!==wanted){b.className=wanted}
      var htmlFv='<span class="fv">'+(on?'★':'☆')+'</span>'+(on?'已收藏':'收藏');
      if(b.innerHTML!==htmlFv){b.innerHTML=htmlFv}
    })
  }
  function sortedFavIds(){
    return Object.keys(favs).sort(function(a,b){return parseInt(a.slice(1),10)-parseInt(b.slice(1),10)});
  }
  function appendFavLinks(host,ids){
    ids.forEach(function(id){
      var a=document.createElement('a');
      a.href='#'+id;a.textContent=favs[id]||id;host.appendChild(a);
    })
  }
  function renderList(){
    var ids=sortedFavIds(),host=$('#favList');
    if(host){
      host.textContent='';
      var h=document.createElement('h5');h.textContent='我的收藏'+(ids.length?'（'+ids.length+'）':'');host.appendChild(h);
      if(!ids.length){
        var empty=document.createElement('a');empty.style.color='var(--faint)';
        empty.textContent='还没有收藏，学习时点「☆ 收藏」把课存进来';host.appendChild(empty);
      }else appendFavLinks(host,ids);
    }
    /* 首页收藏面板（章节测试前）同步；持久化标题只作为纯文本进入 DOM。 */
    var panel=$('#favPanelList'),title=$('#favPanelTitle');
    if(panel){
      panel.textContent='';
      if(title){
        title.textContent='⭐ 我的收藏'+(ids.length?'（'+ids.length+'）':'');
        if(window.__lessonName){
          var hint=document.createElement('span');
          hint.style.cssText='font-weight:700;font-size:.68rem;color:var(--faint)';
          hint.textContent=' 点击直达课程';title.appendChild(hint);
        }
      }
      if(!ids.length){
        var blank=document.createElement('span');blank.className='fav-empty';
        blank.textContent='还没有收藏。在学习中点课程标题旁的「☆ 收藏」，就能把课存到这里。';panel.appendChild(blank);
      }else appendFavLinks(panel,ids);
    }
  }
  document.addEventListener('click',function(e){
    var a=e.target.closest?e.target.closest('#favList a'):null;
    if(a){var sb=$('.sidebar');if(sb)sb.classList.remove('open')}
  });
  function init(){
    var sb=$('.sidebar nav');
    if(sb&&!$('#favList')){
      var d=document.createElement('div');d.className='fav-list';d.id='favList';
      /* 收藏列表放目录标题正下方（原在侧栏最底部） */
      sb.parentElement.insertBefore(d,sb);
    }
    renderBtns();renderList();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
  else init();
  window.addEventListener('load',function(){if(!$('#favList'))init()});
})();


/* ===== 互动模拟器 ×3（判定规则全部来自）===== */
(function(){
  'use strict';
  function $(s){return document.querySelector(s)}
  function $$(s){return Array.prototype.slice.call(document.querySelectorAll(s))}
  function buzz(k){if(window.__buzz)window.__buzz(k)}

  /* --- 模拟器 1：模型 vs 代码（ §1：确定的归代码，模糊的归模型）--- */
  var S1=[
    {t:'算一笔订单的总金额', ok:'code', why:'金额必须分毫不差，代码算 100 万次都一样'},
    {t:'理解用户想干什么', ok:'model', why:'人类意图是模糊的，正是模型擅长的'},
    {t:'从工单里提取关键信息', ok:'model', why:'文本千变万化，需要模型的理解力'},
    {t:'校验密码格式是否合规', ok:'code', why:'规则写死，代码检查是确定的'},
    {t:'把钱从 A 账户转到 B 账户', ok:'code', why:'动钱的副作用必须由代码精确执行，不能让模型自由发挥'},
    {t:'判断客服留言的语气是否焦急', ok:'model', why:'语气判断是语义理解，没有唯一正确答案'}
  ];
  function initS1(){
    var host=$('#sim1Items');if(!host)return;
    var pool=S1.map(function(x,i){return x});
    var order=pool.map(function(x,i){return i});
    order.sort(function(){return Math.random()-.5});
    host.innerHTML='';
    order.forEach(function(idx){
      var it=S1[idx];
      var b=document.createElement('button');
      b.type='button';b.className='sim-item';b.textContent=it.t;
      b.addEventListener('click',function(){
        if(b.disabled)return;
        var pick=(this===null)?'':'';
        b.disabled=true;
        var to=$('#sim1'+(it.ok==='code'?'Code':'Model'));
        if(to)to.appendChild(b);
        /* 判定：点它时就已经分筐——这里改为点任务后弹两个选择 */
      });
      var wrap=document.createElement('div');
      b.addEventListener('click',function handler(e){});
      host.appendChild(b);
    });
    /* 改为点任务后选筐 */
    $$('#sim1Items .sim-item').forEach(function(b,i){
      b.addEventListener('click',function(){
        if(b.disabled)return;
        var idx=Number(b.getAttribute('data-i'));
        var it=S1[idx];
        var pick=prompt2(it.ok);
        function prompt2(){return null}
        /* 简化：按钮自带两个小按钮 */
      });
    });
    /* 简化交互：每个任务点开后出现「代码」「模型」二选一 */
    host.innerHTML='';
    order.forEach(function(idx){
      var it=S1[idx];
      var row=document.createElement('div');
      row.style.cssText='display:flex;flex-wrap:wrap;align-items:center;gap:8px';
      var b=document.createElement('button');
      b.type='button';b.className='sim-item';b.textContent=it.t;b.setAttribute('data-i',idx);
      var bc=document.createElement('button');
      bc.type='button';bc.className='sim-item';bc.textContent='→ 代码';
      var bm=document.createElement('button');
      bm.type='button';bm.className='sim-item';bm.textContent='→ 模型';
      bc.style.display='none';bm.style.display='none';
      b.addEventListener('click',function(){bc.style.display='';bm.style.display=''});
      function answer(which){
        if(bc.disabled)return;
        bc.disabled=true;bm.disabled=true;b.disabled=true;
        var ok=which===it.ok;
        var target=which==='code'?bc:bm;
        target.classList.add(ok?'right':'wrong');
        var note=$('#sim1Note');
        if(note)note.innerHTML=(ok?'✓ ':'✕ ')+it.t+'：'+it.why+(ok?'':'<br>原则：确定的事交给代码，模糊的事交给模型。');
        buzz(ok?'light':'medium');
      }
      bc.addEventListener('click',function(){answer('code')});
      bm.addEventListener('click',function(){answer('model')});
      row.appendChild(b);row.appendChild(bc);row.appendChild(bm);
      host.appendChild(row);
    })
  }

  /* --- 模拟器 2：扇出并行（ §5：独立步骤并行跑）--- */
  function initS2(){
    var seq=$('#sim2Seq'),par=$('#sim2Par');
    if(!seq)return;
    var bars=['#sim2A','#sim2B','#sim2C'].map(function(x){return $(x)});
    function reset(){bars.forEach(function(b){b.style.transition='none';b.style.width='0'});void document.body.offsetWidth;bars.forEach(function(b){b.style.transition='width .5s'})}
    function runSequential(){
      reset();
      bars.forEach(function(b,i){setTimeout(function(){b.style.width='100%'},i*1000)});
      var n=$('#sim2Note');
      if(n)n.innerHTML='⏱ 串行：3 秒。每个查询等上一个做完才开始——慢。';
    }
    function runParallel(){
      reset();
      bars.forEach(function(b){setTimeout(function(){b.style.width='100%'},50)});
      var n=$('#sim2Note');
      if(n)n.innerHTML='扇出并行：1 秒。三个独立查询同时跑——快 3 倍，结果不变。';
    }
    seq.addEventListener('click',function(){runSequential();buzz('light')});
    par.addEventListener('click',function(){runParallel();buzz('light')});
  }

  /* --- 模拟器 3：循环预算（ §6：预算/上限/可衡量目标）--- */
  function initS3(){
    var go=$('#sim3Go'),brake=$('#sim3Brake');
    if(!go)return;
    var n=0,cost=0,tm=null,braked=false;
    function paint(){
      var nn=$('#sim3N'),cc=$('#sim3Cost');
      if(nn)nn.textContent=n;
      if(cc){cc.textContent='¥'+cost.toFixed(2);cc.classList.toggle('ok',braked)}
    }
    function tick(){
      if(braked)return;
      n++;cost+=3.5;paint();
      tm=setTimeout(tick,700);
      var note=$('#sim3Note');
      if(note&&n>=8)note.innerHTML='🔥 还在烧钱！没装刹车的循环不会自己停。点「装上预算刹车」救它。';
    }
    go.addEventListener('click',function(){
      if(tm)clearTimeout(tm);
      n=0;cost=0;braked=false;paint();
      var b=$('#sim3Brake');if(b)b.disabled=false;
      tm=setTimeout(tick,700);
      var note=$('#sim3Note');
      if(note)note.innerHTML='循环跑起来了，每轮 ¥3.50……它不会自己停，因为没人给它设上限。';
      buzz('medium')
    });
    brake.addEventListener('click',function(){
      braked=true;if(tm)clearTimeout(tm);paint();
      var b=$('#sim3Brake');if(b)b.disabled=true;
      var note=$('#sim3Note');
      if(note)note.innerHTML='🛑 已停：成本上限 ¥20 触发，第 '+(Math.ceil(20/3.5))+' 轮刹车。每个循环都要有预算、最大迭代次数和可客观检查的成功条件。';
      buzz('light')
    });
    brake.disabled=true;
  }

  function init(){initS1();initS2();initS3()}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
  else init();
})();

/* ===== 术语链接交互：点击 → 泡泡显示术语卡解释 ===== */
(function(){
  'use strict';
  var TERMS={"智能体": {"en": "Agent", "df": "能自己规划步骤、调用工具、完成任务的 AI 程序，不只是回答问题。"}, "模型": {"en": "Model / LLM", "df": "智能体的「大脑」，负责理解和推理。文档里叫 Claude，实际换成你用的模型即可。"}, "工具": {"en": "Tool", "df": "模型能调用的外部功能，比如查订单、发邮件。相当于给 AI 装上手和脚。"}, "状态": {"en": "State", "df": "任务进行到哪、已经知道什么，相当于 AI 的工作笔记本。"}, "确定性": {"en": "Deterministic", "df": "同样的输入，永远得到同样的结果。比如 1+1 永远等于 2。代码是确定性的，模型不是。"}, "幻觉": {"en": "Hallucination", "df": "模型一本正经地编造不存在的信息。这是为什么重要的事不能只信模型。"}, "不可逆操作": {"en": "Irreversible action", "df": "做了就收不回的动作，比如转钱、删库。必须额外确认。"}, "架构": {"en": "Architecture", "df": "系统的整体搭法——有哪几个部件、各自干什么、怎么配合。"}, "工作流": {"en": "Workflow", "df": "把任务拆成固定步骤，一步步执行，像流水线。"}, "并行": {"en": "Parallel", "df": "几件互不依赖的事同时干，节省时间。"}, "上下文": {"en": "Context", "df": "模型做决定时能看到的信息范围。给太多没用的，反而会干扰它。"}, "护栏": {"en": "Guardrails", "df": "一圈硬性规则，不管模型想干嘛都必须遵守，比如金额上限、审批要求。"}, "审计日志": {"en": "Audit log", "df": "把\"谁在什么时候做了什么\"记下来，出事能查、能追责。"}, "路由": {"en": "Routing", "df": "判断这个任务该走哪条处理路线，像路口的分流牌。"}, "幂等": {"en": "Idempotency", "df": "同一个请求重复发几次，效果跟发一次一样。比如用\"幂等键\"防止重复扣款。"}, "副作用": {"en": "Side effect", "df": "操作改变了外部世界，比如发了邮件、改了数据。相比\"只读查询\"要更谨慎。"}, "输入格式": {"en": "Input schema", "df": "规定工具参数\"必须长什么样\"的说明书，不合格式就拒绝执行。"}, "最小权限": {"en": "Least privilege", "df": "只给完成工作所需的最小权限，不多给一分，出事影响最小。"}, "节点": {"en": "Node", "df": "图里的一个\"工位\"：可以是一个函数、一次模型调用、一个等待状态、或一次人工操作。"}, "边": {"en": "Edge", "df": "工位之间的\"传送带\"，规定了什么条件下走到下一步、传什么数据。"}, "扇出 / 扇入": {"en": "Fan-out / Fan-in", "df": "扇出=把一个任务拆成几路同时跑；扇入=几路结果汇合到一起。"}, "人在环": {"en": "Human in the loop", "df": "关键决策留给人来拍板，机器不能自动放行。"}, "持久化": {"en": "Persistence", "df": "把流程进度存下来，这样等人批完还能接着跑，不会丢。"}, "有界循环": {"en": "Bounded loop", "df": "带上限的循环，\"有界\"=有边界，不会无限跑。"}, "预算": {"en": "Budget", "df": "允许消耗的资源上限：次数、时间、钱。"}, "评估器": {"en": "Evaluator", "df": "负责\"打分判定达标没\"的独立角色。"}, "升级": {"en": "Escalation", "df": "机器搞不定就交给人处理。"}, "交接": {"en": "Handoff", "df": "一个智能体把任务交给另一个时，传递的信息包。"}, "协调者": {"en": "Coordinator", "df": "负责分活和汇总的\"主管\"智能体。"}, "结构化数据": {"en": "Structured data", "df": "格式整齐、字段明确的数据（如 JSON），比大段文字更不容易丢信息。"}, "渐进式披露": {"en": "Progressive disclosure", "df": "信息一层层按需展示，不一次全倒出来。"}, "技能": {"en": "Skill", "df": "打包好的一块专业知识+操作步骤，需要时才加载。"}, "仓库地图": {"en": "Repository map", "df": "代码的\"目录索引\"，让 AI 快速知道东西在哪。"}, "语义记忆": {"en": "Semantic memory", "df": "对稳定偏好和模式的抽象理解，如\"这位用户喜欢简洁的回答\"。"}, "向量库": {"en": "Vector store", "df": "按\"意思相近\"来搜索的存储，适合模糊的语义记忆。"}, "置信度": {"en": "Confidence", "df": "这条记忆有多可信（如 0.86）。弱信号不要轻易记。"}, "来源溯源": {"en": "Provenance", "df": "记下这条记忆从哪来、什么时候、谁给的，方便核对。"}, "轨迹": {"en": "Trajectory", "df": "智能体一路走来的步骤序列。"}, "大模型裁判": {"en": "LLM judge", "df": "用另一个模型来打分，只在\"需要理解意思\"时才用。"}, "评分标准": {"en": "Rubric", "df": "打分的评分细则，规定各项怎么算分。"}, "回归": {"en": "Regression", "df": "改了东西之后，原本好的功能变坏了。"}, "闸门": {"en": "Gate", "df": "发布路上的一道关卡，不过不许往下走。"}, "灰度发布": {"en": "Canary rollout", "df": "先只放给一小部分用户试，没问题再全面放开。"}, "回滚": {"en": "Rollback", "df": "出问题了能一键退回上一个好版本。"}, "可观测性": {"en": "Observability", "df": "通过记录的数据，能看清系统内部在干什么的能力。"}, "追踪": {"en": "Trace", "df": "一次运行的完整事件链，串起来能回放整个过程。"}, "提示词": {"en": "Prompt", "df": "给模型的指令文字，规定角色、规则、输出格式。"}, "生成 vs 审查": {"en": "Generation vs Critique", "df": "\"做\"和\"挑错\"交给不同角色，避免自己既当运动员又当裁判。"}, "全新上下文": {"en": "Fresh context", "df": "审查者不带着执行时的聊天记录，从零开始看，更客观。"}};
  var pop=null, cur=null;
  function ensurePop(){
    if(pop)return pop;
    pop=document.createElement('div');pop.className='term-pop';pop.id='termPop';
    document.body.appendChild(pop);return pop;
  }
  function closePop(){
    if(pop){pop.classList.remove('show');cur=null}
    document.removeEventListener('click',onDoc,false);
  }
  function onDoc(e){
    var tg=e.target;
    if(cur&&(cur.contains(tg)||(pop&&pop.contains(tg))))return;
    closePop();
  }
  document.addEventListener('click',function(e){
    var t=e.target.closest?e.target.closest('.term-link'):null;
    if(!t)return;
    /* 仅课程正文（课节内、非试题区）弹出解释；术语速查表与测试题不加此能力 */
    var sec=t.closest('section.lesson');
    if(!sec||!/^c\d+$/.test(sec.id||''))return;
    if(t.closest('.quiz'))return;
    e.preventDefault();
    var term=t.getAttribute('data-term');
    var d=TERMS[term];
    if(!d)return;
    if(cur===t){closePop();return}
    closePop();
    cur=t;
    var p=ensurePop();
    p.innerHTML='<div class="tp-nm">'+term+(d.en?'<span class="en">'+d.en+'</span>':'')+'</div>'+
      '<div class="tp-df"><b>'+d.df+'</b></div>'+
      '<a href="#gloss">查看完整术语速查表 →</a>';
    var r=t.getBoundingClientRect();
    p.classList.add('show');
    var pw=p.offsetWidth, ph=p.offsetHeight;
    var left=Math.max(10,Math.min(window.innerWidth-pw-10,r.left+r.width/2-pw/2));
    var top=r.top-ph-10;
    if(top<70)top=r.bottom+10;
    p.style.left=left+'px';
    p.style.top=top+'px';
    setTimeout(function(){document.addEventListener('click',onDoc)},0);
  });
  window.addEventListener('scroll',function(){if(cur)closePop()},{passive:true});
})();


var QUIZ_BANK={"board1":{"chapters":[0,1,2,3],"items":[{"q":"原型进生产环境慢，主要时间花在哪里？","o":["写更多代码","系统权限、专家评审、风控签字","等模型变聪明","买更快的服务器"],"a":1,"e":"✓ 大部分时间花在 Agent 周围的工作——系统访问、专家时间、风控合规签字。","s":"开篇引言"},{"q":"把从想法到上线的过程分成几个阶段？","o":["3 个","8 个","5 个","13 个"],"a":2,"e":"✓ 5 个阶段，共 13 个步骤。13 是步骤数，不是阶段数。","s":"引言"},{"q":"公司的「野心」主要影响什么？","o":["挑哪些用例、离技术前沿多近","办公室装修","员工午饭吃什么","服务器品牌"],"a":0,"e":"✓ 野心决定你优先挑哪些用例，以及它们离技术前沿有多近。","s":"课程自测"},{"q":"一个用例「很适合 Agent」但「还没准备好」，该怎么处理？","o":["直接开工","永久放弃","换更大的模型","放进延后抽屉，列清楚缺什么"],"a":3,"e":"✓ 这类用例进入 Delay（延后），附一份简短的「需要改变什么」清单。","s":"课程自测"},{"q":"几天就能做出能跑的 Agent 原型，但进生产环境慢，主要慢在哪？","o":["模型推理太慢","界面设计","系统权限、专家评审时间、风控签字","写代码本身"],"a":2,"e":"大部分时间花在 Agent 周围的工作——系统访问、专家评审、风控合规签字。","s":"开篇"},{"q":"这套方法论一共分为几个阶段、几个步骤？","o":["5 阶段 13 步","3 阶段 8 步","4 阶段 10 步","6 阶段 20 步"],"a":0,"e":"The methodology has five phases and 13 steps。","s":"引言"},{"q":"公司的「野心」和「节奏」分别影响什么？","o":["野心影响代码风格，节奏影响配色","两者都只影响预算","两者都没影响","野心影响挑哪些用例，节奏影响转型推进方式"],"a":3,"e":"Phase 1 开篇：ambition shapes the use cases；pace shapes your approach。","s":"Phase 1 开篇"},{"q":"用例筛选的第一个检查点问的是什么？","o":["预算够不够","是否 agent-shaped（技术上+商业上）","领导同不同意","模型多大"],"a":1,"e":"步骤 01：Checkpoint 1 asks whether it is agent-shaped, through technical and commercial lens。","s":"Phase 1 · 01"},{"q":"下面哪种活最不该用 Agent？","o":["规则写下来后完全确定的流程","需要跨系统判断的理赔审核","要理解模糊政策的案子","需要解释的决策备忘录"],"a":0,"e":"常见失败是给完全确定的工作造了 Agent——规则写下来后发现写段代码就行。","s":"Phase 1 · 01"},{"q":"一次性分类或摘要任务，建议优先用什么？","o":["多智能体团队","图工作流","循环","一次 API 调用"],"a":3,"e":"a single API call for a one-pass classification or summarization task。","s":"Phase 1 · 01"},{"q":"「可验证输出」属于哪一半清单？","o":["商业侧","技术侧","都不属于","两侧都算"],"a":1,"e":"技术侧清单含 verifiable output（结构化可检查的输出）。","s":"Phase 1 · 01"},{"q":"下面哪个不是技术侧清单的问题？","o":["编排：是否跨多步多系统","判断：是否需要理解上下文","算上单案成本后 ROI 是否达标","可引导：有没有 SOP 或模板"],"a":2,"e":"ROI、量、频率属于商业侧清单。","s":"Phase 1 · 01"},{"q":"「补偿性控制」指的是什么？","o":["多给 Agent 一点 token","把模型换成更大的","延长上线时间","分层设置控制，漏一道不至于直接流到最终输出"],"a":3,"e":"controls are layered，so that one missed check does not always lead to an agent error reaching final output。","s":"Phase 1 · 01"},{"q":"一个用例「像 Agent」但「没准备好」，应该放进哪个抽屉？","o":["立即开工","Delay 延后，并列出缺什么","永久放弃","换更小模型"],"a":1,"e":"agent-shaped but not ready goes to Delay，附一份需要改变的清单。","s":"Phase 1 · 01"},{"q":"开工前必须就绪的五项里不包括哪项？","o":["系统与测试环境","流程知识与数据访问","员工的通勤距离","业务 DRI、专家、工程师"],"a":2,"e":"五项：systems/environments、process knowledge、data access、people、security/compliance。","s":"Phase 1 · 01"},{"q":"为什么建议第一天就启动权限申请和安全审查？","o":["因为别的团队慢，往往比构建本身还久","因为写好写","因为领导爱看","因为没有别的活"],"a":0,"e":"start access requests and reviews on day one, since they often depend on other teams and can take longer than the build。","s":"Phase 1 · 01"}]},"board2":{"chapters":[4,5,6,7],"items":[{"q":"什么情况下「不该」造 Agent 而是写代码？","o":["需要理解模糊政策时","一旦把规则写下来，整件事完全确定时","要跨多个系统时","输出需要写报告时"],"a":1,"e":"✓ 常见失败就是：造了 Agent 后发现这活是完全确定的，写段代码就行。","s":"课程自测"},{"q":"下面哪个属于清单的「商业侧」问题？","o":["工作是否跨多个系统","有没有写好的 SOP","算上单案成本后量和频率够不够","输出是否结构化可检查"],"a":2,"e":"✓ 量、频率、ROI 属于商业侧；其他三个属于技术侧。","s":"课程自测"},{"q":"构建进度风险主要来自哪里？","o":["权限、环境、专家时间、审批这些清单项","模型不够聪明","代码写得慢","界面不好看"],"a":0,"e":"✓ most of the schedule risk sits in this list——权限、环境、专家、合规。","s":"课程自测"},{"q":"Discovery 的访谈最好怎么处理？","o":["只做一次大访谈","完全靠旧文档","让 AI 自己猜","录下来让 Claude 分析"],"a":3,"e":"✓ 把「录音供 Claude 分析」列为加速 Discovery 的条件之一。","s":"课程自测"},{"q":"大部分企业的流程知识状况是？","o":["文档齐全且最新","没写下来，写下来的也常过期","存在云端自动同步","只有 AI 知道"],"a":1,"e":"knowledge of how work is done today is not written down, and where it is, it is often out of date。","s":"Phase 2 · 02"},{"q":"下面哪项不是列出的 Discovery 加速条件？","o":["全靠直觉不用记录","写得清楚的 SOP","把访谈录下来让 Claude 分析","一个能裁决矛盾的业务 DRI"],"a":0,"e":"列了 SOP、edge cases、DRI、SME 时间、录音供分析。","s":"Phase 2 · 02"},{"q":"建议什么时候开始写 ARD？","o":["上线前一周","代码写完以后","永远不写","Discovery 第一天"],"a":3,"e":"关键提示：start the ARD on day one of discovery，before most sections can be filled in。","s":"Phase 2 · 02"},{"q":"ARD 草稿里的「空格」有什么用？","o":["说明项目失败","降低分数","正好当每次深挖会的议程","没有用"],"a":2,"e":"gaps in the draft set the agenda for each deep-dive session。","s":"Phase 2 · 02"},{"q":"设计 Agent 架构之前，建议先做什么？","o":["直接照搬现有流程","先买服务器","先写测试用例","先重新想象有 Agent 后的端到端流程"],"a":3,"e":"before designing the agent, reimagine the process。","s":"Phase 2 · 03"},{"q":"目标态流程写到什么细度？","o":["越粗略越好","和现状一样细，便于专家并排核对","只写结论","不需要写"],"a":1,"e":"关键提示：write it at the same level of detail as the current state。","s":"Phase 2 · 03"},{"q":"目标态里不需要明确哪一风险？","o":["哪些步骤归 Agent","人在哪里复核","员工的星座","Agent 处理不了的案子怎么办"],"a":2,"e":"列出：agent steps / human steps / review points / cases the agent cannot handle。","s":"Phase 2 · 03"},{"q":"MCP 服务器设计时，工具应该围绕什么组织？","o":["Agent 的任务","每个 API 端点","团队人数","服务器价格"],"a":0,"e":"design tools around the agent 的 tasks rather than mirroring every API endpoint。","s":"Phase 2 · 04"},{"q":"建议一个平台怎么建？","o":["每个用例建一个","每个业务单元或全公司建一个，供新 Agent 复用","每个工程师建一个","不需要平台"],"a":1,"e":"关键提示：one platform per enterprise or business unit works well；a new platform for each use case does not。","s":"Phase 2 · 04"},{"q":"Agent 运行时设计必须考虑什么？","o":["界面配色","Logo 大小","隔离、密钥处理、网络访问","字体选择"],"a":2,"e":"runtime design must account for isolation, credential handling, and network access。","s":"Phase 2 · 04"},{"q":"验收标准里「关键错误」指的是？","o":["和风控约定的绝不能犯或必须抓住的少数错误","随便的小错","UI 上的错别字","所有错误"],"a":0,"e":"a short list of mistakes agreed with risk and compliance that the agent must never make or must always catch。","s":"Phase 2 · 05"},{"q":"验收标准什么时候锁定？","o":["开工第一天就永远不能改","上线后一个月","从不锁定","生产测试之前锁定，上线后还能继续改进"],"a":3,"e":"lock the targets before production testing；the agreed bar is a gate, not a ceiling。","s":"Phase 2 · 05"},{"q":"移动的验收线为什么危险？","o":["省钱","让模型更快","是上线延期的常见原因","没有危险"],"a":2,"e":"a bar that keeps moving is a common reason a go-live is delayed。","s":"Phase 2 · 05"}]},"board3":{"chapters":[8,9,10,11],"items":[{"q":"为什么建议 Discovery 第一天就开写 ARD？","o":["为了好看","空白部分正好成为每次深挖会的议程","为了凑页数","因为领导要看"],"a":1,"e":"✓ 草稿里的空格能当议程，比开放式访谈更省专家时间。","s":"课程自测"},{"q":"目标态流程要写得多细？","o":["粗略写几句就行","越模糊越灵活","和现状一样细，方便专家并排核对","只写 Agent 做的部分"],"a":2,"e":"✓ 写同样的细度，业务专家才能并排对照，确认没漏掉现有工作。","s":"课程自测"},{"q":"工具应该按什么来设计？","o":["围着 Agent 的任务来设计","照抄每个 API 接口","按团队人数","按服务器型号"],"a":0,"e":"✓ 工具要围绕 Agent 的任务组织，而不是镜像每个 API 端点。","s":"课程自测"},{"q":"验收标准应该在什么时候锁定？","o":["开工第一天","上线之后","永远不锁","生产测试之前"],"a":3,"e":"✓ 先约定、再用真实数据微调，但生产测试前必须锁定。","s":"课程自测"},{"q":"原型由哪四个基本件组成？","o":["服务器/数据库/缓存/日志","提示词/技能/工具/知识","前端/后端/测试/部署","图表/表格/文字/图片"],"a":1,"e":"步骤 06：system prompt, skills, tools, knowledge。","s":"Phase 3 · 06"},{"q":"为什么先做原型给专家看？","o":["比文档便宜","专家喜欢好看的","比看书面规格得到反馈快得多","法律规定"],"a":2,"e":"关键提示：SMEs give feedback on a prototype much faster than on a written spec。","s":"Phase 3 · 06"},{"q":"构建评估集，最推荐的数据来源是？","o":["专家手工挑的老案例","编造的合成数据","网上公开数据","生产系统全量快照"],"a":3,"e":"best starting point is a snapshot of every production system the agent reads, for all cases in a period。","s":"Phase 3 · 07"},{"q":"对「合成数据」的态度是？","o":["完全依赖它","不建议在首个原型之外依赖它","越多越好","只用它"],"a":1,"e":"advise against relying on it beyond first prototypes。","s":"Phase 3 · 07"},{"q":"评估数据为什么要保持生产数据的「脏」？","o":["好看","题目要和上线时面对的世界一致","省空间","没有原因"],"a":1,"e":"Freeze inputs as the agent sees them. No pre-cleaning or cherry-picking。","s":"Phase 3 · 07"},{"q":"「保留理由不只是标签」的意思是？","o":["只存对错","存得越多越好","存判断依据，才知道怎么修","不存结果"],"a":2,"e":"keep the rationale, not just the label。","s":"Phase 3 · 07"},{"q":"Held-out 集的作用是什么？","o":["防止 Agent 只对评估集优化，发版前验证真实能力","让分数好看","省算力","替代黄金集"],"a":0,"e":"prevent tuning to the eval set rather than the task；check against it before each release。","s":"Phase 3 · 07"},{"q":"爬山一轮的正确顺序是？","o":["改→跑→看→聚类","聚类→改→上线","看→猜→改","跑全套→看轨迹→聚类失败→改基本件→重跑"],"a":3,"e":"步骤 08：Run the full set / Read the traces / Cluster the failures / Patch the primitives。","s":"Phase 3 · 08"},{"q":"聚类失败后，建议先修哪个？","o":["最近出现的一个","最便宜的","最常见的失败模式","领导指定的"],"a":2,"e":"we typically fix the most common mode first, rather than the most recent case。","s":"Phase 3 · 08"},{"q":"举例：审核员标「批准」但 Agent 拒绝，可能说明什么？","o":["政策更新了，Agent 可能才是对的","Agent 坏了","数据丢了","模型太慢"],"a":0,"e":"a claims reviewer might have labeled approve, while the agent correctly denied it because policy was updated last quarter.","s":"Phase 3 · 08"},{"q":"建议给爬山设预算和停止规则，原因是什么？","o":["为了好看","法律要求","没有原因","每轮跑全套+评分，长任务成本累积很快"],"a":3,"e":"each round runs every case with graders, and cost of long agent runs can add up quickly。","s":"Phase 3 · 08"},{"q":"生产环境搭好后，建议先做什么？","o":["直接上线","冒烟测试，确认每个工具都通、能办完一个案子","删除测试环境","休息"],"a":1,"e":"run a production smoke test to confirm the agent reaches every tool and can complete a case。","s":"Phase 3 · 09"},{"q":"影子模式中，Agent 的输出如何处理？","o":["不采纳，只和现有流程一起被打分","直接生效","发给客户","删除"],"a":0,"e":"run the agent on live cases without acting on its outputs；SMEs grade both on the same rubric。","s":"Phase 3 · 10"},{"q":"为什么建议尽早进入影子模式？","o":["省钱","好看","法律要求","能减少在快照上的爬山，暴露集成问题，测成本延迟"],"a":3,"e":"关键提示：get into production shadow mode as early as possible；hillclimbing can continue here。","s":"Phase 3 · 10"}]},"board4":{"chapters":[12,13,14,15],"items":[{"q":"为什么建议早点做原型给专家看？","o":["原型更便宜","专家给原型的反馈比给书面规格快得多","原型不需要工具","为了好看"],"a":1,"e":"✓ SMEs give feedback on a prototype much faster than on a written spec。","s":"课程自测"},{"q":"最推荐用什么来构建评估集？","o":["专家手工挑的历史案例","编出来的假数据","生产系统全量快照","网上抓的公开数据"],"a":2,"e":"✓ 最佳起点是对 Agent 要读的生产系统做快照，覆盖一段时间全部案例。","s":"课程自测"},{"q":"为什么要留一批「从不用来改进」的题目？","o":["防止 Agent 背题而不是学会干活","省钱","让报告好看","没有原因"],"a":0,"e":"✓ 反复改提示词可能让 Agent 只对考题优化；保留集用来验证真实能力。","s":"课程自测"},{"q":"聚类错题这一环节，建议先修哪一类？","o":["最近出现的那一个","最容易修的那一个","领导提的那一个","最常见的失败模式"],"a":3,"e":"✓ 先修最常见的模式，而不是最近出现的个案——这样才是针对流程而非个案。","s":"课程自测"},{"q":"上线签字时，go/no-go 为什么应该「几乎是机械的」？","o":["因为领导说了算","因为不用管","因为标准第 2 阶段就定了、证据第 3 阶段就攒齐了","因为模型自己决定"],"a":2,"e":"步骤 11：criteria agreed in Phase 2, evidence gathered in Phase 3。","s":"Phase 4 · 11"},{"q":"上线阶段的两个常见失败模式是？","o":["没有单一决策人、运营没准备好","模型太慢、太贵","工具太多、太少","文档太长、太短"],"a":0,"e":"No single decision owner / Operations are not ready。","s":"Phase 4 · 11"},{"q":"分阶段推广时，建议先从哪类案子开始？","o":["最难的","影子模式里表现最好的案子类型","随机的","最便宜的"],"a":1,"e":"starts with the case types where the agent did best in production shadow mode。","s":"Phase 5 · 12"},{"q":"关于人工复核，的态度是？","o":["永远不能减少","立刻全部取消","随着拿到证据逐步减少，降到抽查更小样本","完全不提"],"a":2,"e":"review comes down the same way, with agreement on evidence that lets them move to smaller samples。","s":"Phase 5 · 12"},{"q":"对「推翻 Agent 输出」的态度是？","o":["这是故障","禁止","是正常的、被期待的，需要培训用户","无所谓"],"a":2,"e":"they need to know that overriding it is expected rather than a sign that something has gone wrong。","s":"Phase 5 · 12"},{"q":"建议谁来做 Agent 的 owner？","o":["通常是技术负责人加业务专家负责人","随便一个人","只有 CEO","不需要 owner"],"a":0,"e":"usually the tech lead for the use case along with the SME lead。","s":"Phase 5 · 13"},{"q":"owner 上线后的两项关键职责是？","o":["写代码和画 UI","招人和裁员","买服务器和卖产品","持续测量，以及让 Agent 与 SOP 同步"],"a":3,"e":"Measuring the agent / Keeping the agent and the SOP in step。","s":"Phase 5 · 13"},{"q":"为什么发现错案要加进黄金数据集？","o":["为了好看","让下次改动自动测到它","增加文件大小","没有原因"],"a":1,"e":"when reviewers find a case the agent got wrong, add it to the golden dataset so the next change is tested against it。","s":"Phase 5 · 13"},{"q":"有了评估集后，模型升级应该被当成什么？","o":["日常改动","大项目","灾难","不可能的事"],"a":0,"e":"with the eval suite in place, the team can treat a model upgrade as a routine change。","s":"Phase 5 · 13"},{"q":"流程 SOP 改了，要求怎么做？","o":["只改 SOP","都不改","等明年再说","同时改 Agent 指令，避免新旧指导并存"],"a":3,"e":"when a procedure changes, update the agent 的 instructions at the same time。","s":"Phase 5 · 13"},{"q":"一个项目的产出除了 Agent 本身，还包括什么？","o":["只有 Agent","筛选检查点、MCP、运行时、评估集、验收框架、运行手册和更懂方法的团队","只有文档","只有模型"],"a":1,"e":"The production agent is just one output. The others are: use case prioritization checkpoints, MCP servers, runtime, eval suite, acceptance criteria framework, runbooks, a team。","s":"结尾"},{"q":"项目周期里真正的「长杆」是什么？","o":["写代码","模型训练","环境准备、系统访问、专家档期、范围界定和签字","做 PPT"],"a":2,"e":"the build itself is rarely the long pole. Environment setup, system access, expert availability, scope definition, and sign-off are。","s":"结尾"},{"q":"给出的缩短周期三条捷径不包括？","o":["开工前查技术就绪度","指定真正有时间的专家","提前约定验收标准","推迟所有审查"],"a":3,"e":"三条：check technical readiness before kickoff, name SMEs with allocated time, agree acceptance criteria up front。","s":"结尾"}]},"board5":{"chapters":[16,17,18,19],"items":[{"q":"影子模式里，Agent 的输出会怎样处理？","o":["直接生效","不采纳，只用来打分观察","删掉","发给客户"],"a":1,"e":"✓ 影子模式是并排跑但不 acting on its outputs——只打分、不生效。","s":"课程自测"},{"q":"上线阶段最常见的两个失败模式是什么？","o":["模型太慢 / 太贵","界面丑 / 文档少","没人拍板 / 运营没准备好","工具太多 / 太少"],"a":2,"e":"✓ 缺单一决策人、运营未就绪（无负责人/回滚触发/培训）。","s":"课程自测"},{"q":"减少人工复核的依据应该是什么？","o":["和业务、风险团队约定的证据","领导感觉","随机决定","Agent 自己说没问题"],"a":0,"e":"✓ 要有与业务和风险方约定的证据，才逐步降到抽查更小样本。","s":"课程自测"},{"q":"构建一个 Agent 项目时，真正的「长杆」（瓶颈）通常是？","o":["写提示词","选模型","做界面","环境、权限、专家档期、范围与签字"],"a":3,"e":"✓ 构建本身很少是瓶颈，慢的是周围那些协调工作。","s":"结尾总结"},{"q":"几天就能做出能跑的 Agent 原型，但进生产环境慢，主要慢在哪？","o":["模型推理太慢","界面设计","系统权限、专家评审时间、风控签字","写代码本身"],"a":2,"e":"大部分时间花在 Agent 周围的工作——系统访问、专家评审、风控合规签字。","s":"开篇"},{"q":"这套方法论一共分为几个阶段、几个步骤？","o":["5 阶段 13 步","3 阶段 8 步","4 阶段 10 步","6 阶段 20 步"],"a":0,"e":"The methodology has five phases and 13 steps。","s":"引言"},{"q":"公司的「野心」和「节奏」分别影响什么？","o":["野心影响代码风格，节奏影响配色","两者都只影响预算","两者都没影响","野心影响挑哪些用例，节奏影响转型推进方式"],"a":3,"e":"Phase 1 开篇：ambition shapes the use cases；pace shapes your approach。","s":"Phase 1 开篇"},{"q":"大部分企业的流程知识状况是？","o":["文档齐全且最新","没写下来，写下来的也常过期","存在云端自动同步","只有 AI 知道"],"a":1,"e":"knowledge of how work is done today is not written down, and where it is, it is often out of date。","s":"Phase 2 · 02"},{"q":"下面哪项不是列出的 Discovery 加速条件？","o":["全靠直觉不用记录","写得清楚的 SOP","把访谈录下来让 Claude 分析","一个能裁决矛盾的业务 DRI"],"a":0,"e":"列了 SOP、edge cases、DRI、SME 时间、录音供分析。","s":"Phase 2 · 02"},{"q":"建议什么时候开始写 ARD？","o":["上线前一周","代码写完以后","永远不写","Discovery 第一天"],"a":3,"e":"关键提示：start the ARD on day one of discovery，before most sections can be filled in。","s":"Phase 2 · 02"},{"q":"原型由哪四个基本件组成？","o":["服务器/数据库/缓存/日志","提示词/技能/工具/知识","前端/后端/测试/部署","图表/表格/文字/图片"],"a":1,"e":"步骤 06：system prompt, skills, tools, knowledge。","s":"Phase 3 · 06"},{"q":"为什么先做原型给专家看？","o":["比文档便宜","专家喜欢好看的","比看书面规格得到反馈快得多","法律规定"],"a":2,"e":"关键提示：SMEs give feedback on a prototype much faster than on a written spec。","s":"Phase 3 · 06"},{"q":"构建评估集，最推荐的数据来源是？","o":["专家手工挑的老案例","编造的合成数据","网上公开数据","生产系统全量快照"],"a":3,"e":"best starting point is a snapshot of every production system the agent reads, for all cases in a period。","s":"Phase 3 · 07"},{"q":"对「合成数据」的态度是？","o":["完全依赖它","不建议在首个原型之外依赖它","越多越好","只用它"],"a":1,"e":"advise against relying on it beyond first prototypes。","s":"Phase 3 · 07"},{"q":"上线签字时，go/no-go 为什么应该「几乎是机械的」？","o":["因为领导说了算","因为不用管","因为标准第 2 阶段就定了、证据第 3 阶段就攒齐了","因为模型自己决定"],"a":2,"e":"步骤 11：criteria agreed in Phase 2, evidence gathered in Phase 3。","s":"Phase 4 · 11"},{"q":"上线阶段的两个常见失败模式是？","o":["没有单一决策人、运营没准备好","模型太慢、太贵","工具太多、太少","文档太长、太短"],"a":0,"e":"No single decision owner / Operations are not ready。","s":"Phase 4 · 11"},{"q":"分阶段推广时，建议先从哪类案子开始？","o":["最难的","影子模式里表现最好的案子类型","随机的","最便宜的"],"a":1,"e":"starts with the case types where the agent did best in production shadow mode。","s":"Phase 5 · 12"},{"q":"关于人工复核，的态度是？","o":["永远不能减少","立刻全部取消","随着拿到证据逐步减少，降到抽查更小样本","完全不提"],"a":2,"e":"review comes down the same way, with agreement on evidence that lets them move to smaller samples。","s":"Phase 5 · 12"}]}};

/* ===== 章节测 / 全书测引擎 ===== */
(function(){
  'use strict';
  function $(s){return document.querySelector(s)}
  function $$(s){return Array.prototype.slice.call(document.querySelectorAll(s))}
  function shuffle(a){for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t}return a}
  var EXAMS={
    b1:{name:'入门 · 先建立直觉',bank:'board1',n:5},
    b2:{name:'核心 · 两种控制系统',bank:'board2',n:5},
    b3:{name:'大脑 · 知识与记忆',bank:'board3',n:5},
    b4:{name:'可靠 · 怎么保证质量',bank:'board4',n:5},
    b5:{name:'落地 · 从想法到产品',bank:'board5',n:5},
    final:{name:'全书综合测试',bank:'all',n:20}
  };
  var cur=null,answers=[],idx=0;
  function pick(bankName,n){
    var pool=[];
    if(bankName==='all'){
      Object.keys(QUIZ_BANK).forEach(function(k){pool=pool.concat(QUIZ_BANK[k].items)});
    }else pool=QUIZ_BANK[bankName].items.slice();
    return shuffle(pool.slice()).slice(0,n)
  }
  function start(key){
    var cfg=EXAMS[key];if(!cfg)return;
    cur={key:key,cfg:cfg,qs:pick(cfg.bank,cfg.n)};
    answers=[];idx=0;
    $('#examTitle').textContent=cfg.name;
    $('#examroom').hidden=false;
    $('#examResult').innerHTML='';
    render();
    var room=$('#examroom');if(room&&room.scrollIntoView){try{room.scrollIntoView({behavior:'smooth',block:'start'})}catch(e){}}
  }
  function render(){
    var q=cur.qs[idx];
    $('#examProg').textContent='第 '+(idx+1)+' 题 / 共 '+cur.qs.length+' 题';
    var h='<div class="eq"><div class="eq-q">Q'+(idx+1)+'. '+q.q+'</div><div class="eq-opts">';
    for(var i=0;i<q.o.length;i++){
      var cls=answers[idx]===undefined?'':(i===q.a?' right':(i===answers[idx]?' wrong':''));
      h+='<button type="button" data-eo="'+i+'"'+(answers[idx]!==undefined?' disabled':'')+' class="'+cls+'">'+String.fromCharCode(65+i)+'. '+q.o[i]+'</button>'
    }
    h+='</div>';
    if(answers[idx]!==undefined){
      h+='<div class="eq-exp">'+(answers[idx]===q.a?'✓ 答对了。':'✕ 正确答案：'+String.fromCharCode(65+q.a)+'. '+q.o[q.a])+' '+q.e+'</div>';
      h+='<div class="exam-src">出处：'+q.s+'</div>';
      if(idx===cur.qs.length-1)h+='<button type="button" id="examSubmit2" style="margin-top:12px;width:100%;border:none;border-radius:10px;background:var(--brand);color:#fff;font-weight:800;padding:12px;cursor:pointer">交卷看分</button>';
      else h+='<button type="button" id="examNext2" style="margin-top:12px;width:100%;border:1.5px solid var(--brand);background:var(--brand-soft);color:var(--brand);font-weight:800;padding:11px;border-radius:10px;cursor:pointer">下一题</button>';
    }
    h+='</div>';
    $('#examQ').innerHTML=h;
    $('#examPrev').hidden=idx===0;
    $('#examNext').hidden=true;
    $('#examSubmit').hidden=true;
    /* 交卷后题目区整体锁定：隐藏导航与选项，避免 prev 复活题目与结果并存 */
    $$('#examQ [data-eo]').forEach(function(b){
      b.addEventListener('click',function(){
        if(answers[idx]!==undefined)return;
        var i=Number(b.getAttribute('data-eo'));
        answers[idx]=i;
        if(window.__buzz)window.__buzz(i===q.a?'light':'medium');
        render();
      })
    });
    var nx=$('#examNext2');
    if(nx)nx.addEventListener('click',function(){if(idx<cur.qs.length-1){idx++;render()}});
    var sb=$('#examSubmit2');
    if(sb)sb.addEventListener('click',finish);
  }
  function lockExam(){
    $('#examQ').innerHTML='';
    $('#examPrev').hidden=true;
    $('#examNext').hidden=true;
    $('#examSubmit').hidden=true;
  }
  function finish(){
    lockExam();
    var right=0;
    cur.qs.forEach(function(q,i){if(answers[i]===q.a)right++});
    var total=cur.qs.length;
    var pct=Math.round(right/total*100);
    var msg;
    if(pct===100)msg='满分！你已经摸到 FDE 的门了';
    else if(pct>=80)msg='优秀！这个板块你已经吃透了。';
    else if(pct>=60)msg='👍 及格！错题解析回看看。';
    else msg='🌱 别急，回对应课程再读一遍，测试随时再来。';
    $('#examResult').innerHTML='<div class="final-line">'+right+' / '+total+'（'+pct+' 分）</div><div style="text-align:center;font-size:.86rem">'+msg+'</div>';
    if(window.__buzz)window.__buzz(right/total>=0.8?'light':'medium');
    if(cur.key==='final'){
      if(window.__showCertActions)window.__showCertActions(right,total);
    }
    var note=$('#examResult');
    if(note)note.innerHTML+='<p style="text-align:center;font-size:.7rem;color:var(--faint);margin-top:10px">每题都标注了出处，可回对应课程复查。</p>'
  }
  document.addEventListener('click',function(e){
    var b=e.target.closest?e.target.closest('[data-examstart]'):null;
    if(b){start(b.getAttribute('data-examstart'));return}
    if(e.target.id==='examPrev'&&idx>0){idx--;render()}
    if(e.target.id==='examNext'&&idx<cur.qs.length-1){idx++;render()}
    if(e.target.id==='examSubmit')finish();
  })
})();
