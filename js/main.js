(function () {
  'use strict';

  /* ---------- English translations ----------
   * Bengali text lives in index.html. Each element with data-i18n="key"
   * gets the matching English string below when English is selected.
   */
  var EN = {
    'skip': 'Skip to main content',
    'menu': 'Menu',
    'org.short': 'Search Human Rights Society',
    'org.country': 'Bangladesh',
    'org.full': 'Search Human Rights Society Bangladesh',
    'nav.about': 'About',
    'nav.programs': 'Programs',
    'nav.news': 'News',
    'nav.report': 'Report',
    'nav.join': 'Get involved',
    'nav.contact': 'Contact',

    'hero.eyebrow': 'Human dignity, rights for all',
    'hero.title': 'Standing up for the rights of every person',
    'hero.lead': 'Search Human Rights Society Bangladesh stands by victims of human rights violations, builds awareness and helps people seek justice.',
    'hero.cta1': 'Report a violation',
    'hero.cta2': 'Join us',

    'about.eyebrow': 'About us',
    'about.title': 'Who we are',
    'about.p1': 'Search Human Rights Society Bangladesh is a non-political, non-profit human rights organization. We believe every person deserves equal dignity and rights, regardless of ethnicity, religion, colour, gender or social status.',
    'about.placeholder': '[Add founding year, registration number and a short history here]',
    'about.mission.t': 'Mission',
    'about.mission.d': 'To prevent human rights violations, support victims and spread rights awareness in society.',
    'about.vision.t': 'Vision',
    'about.vision.d': 'A Bangladesh where every person can live safely, with dignity and with access to justice.',
    'about.values.t': 'Values',
    'about.values.d': 'Impartiality, transparency, confidentiality and putting the dignity of victims first.',

    'programs.eyebrow': 'Programs',
    'programs.title': 'What we do',
    'p1.t': 'Legal aid',
    'p1.d': 'Helping poor and vulnerable victims get legal advice and the support they need.',
    'p2.t': 'Fact-finding',
    'p2.d': 'On-the-ground investigation of violations, gathering evidence and publishing reports.',
    'p3.t': 'Awareness',
    'p3.d': 'Workshops, community meetings and campaigns in schools, colleges and villages.',
    'p4.t': 'Women and children',
    'p4.d': 'Working against violence toward women and children, child marriage and child labour.',
    'p5.t': 'Victim support',
    'p5.d': 'Emotional support for victims and families, and connecting them with services.',
    'p6.t': 'Policy and advocacy',
    'p6.d': 'Engaging authorities and calling for policy change to protect human rights.',
    'programs.placeholder': '[These are sample programs. Replace them with your organization’s real work]',

    'news.eyebrow': 'News and reports',
    'news.title': 'Latest news',
    'news.date': 'Date: [add]',
    'n1.t': '[News headline 1]',
    'n2.t': '[News headline 2]',
    'n3.t': '[News headline 3]',
    'n.d': '[Write a short summary of the news or activity here.]',

    'report.eyebrow': 'Report',
    'report.title': 'Report a human rights violation',
    'report.p1': 'If you or someone you know has suffered a human rights violation, let us know. Your identity will be kept confidential.',
    'report.emergency.t': 'In an emergency',
    'report.emergency.d': 'If a life is at risk, call the national emergency service 999 now.',
    'f.name': 'Your name (optional)',
    'f.contact': 'Phone or email (optional)',
    'f.district': 'District',
    'f.date': 'Date of incident',
    'f.type': 'Type of incident',
    'f.type.choose': 'Choose one',
    'f.type.1': 'Physical abuse',
    'f.type.2': 'Violence against women or children',
    'f.type.3': 'Unlawful detention or harassment',
    'f.type.4': 'Land or property grabbing',
    'f.type.5': 'Discrimination',
    'f.type.6': 'Other',
    'f.details': 'What happened *',
    'f.required': 'Please describe what happened.',
    'f.anon': 'Keep my identity confidential',
    'f.submit': 'Send report',

    'join.eyebrow': 'Get involved',
    'join.title': 'Stand up for human rights with us',
    'join.vol.t': 'Volunteer',
    'join.vol.d': 'Give your time and skills. Lawyers, students, journalists and social workers are all welcome.',
    'join.vol.cta': 'Contact us',
    'join.don.t': 'Donate',
    'join.don.d': 'Your donation funds legal aid for victims and our awareness programs.',
    'join.don.placeholder': '[Add bank account / bKash / Nagad details here]',

    'contact.eyebrow': 'Contact',
    'contact.title': 'Get in touch',
    'contact.addr': 'Address',
    'contact.addr.v': '[Add office address]',
    'contact.phone': 'Phone',
    'contact.phone.v': '[Add phone number]',
    'contact.email': 'Email',
    'contact.email.v': '[Add email address]',
    'contact.social': 'Social media',
    'c.name': 'Name *',
    'c.email': 'Email or phone *',
    'c.msg': 'Message *',
    'c.submit': 'Send message',

    'footer.tag': 'Human dignity, rights for all.',
    'footer.rights': 'Search Human Rights Society Bangladesh. All rights reserved.'
  };

  var MSG = {
    bn: {
      notConnected: 'ধন্যবাদ। এই ফর্মটি এখনো কোনো সার্ভারের সাথে যুক্ত করা হয়নি, তাই তথ্য পাঠানো হয়নি। অনুগ্রহ করে নিচের যোগাযোগ তথ্য ব্যবহার করুন।',
      required: 'অনুগ্রহ করে তারকাচিহ্নিত (*) ঘরগুলো পূরণ করুন।',
      toggle: 'English', toggleLabel: 'Switch to English', toggleLang: 'en',
      title: 'সার্চ হিউম্যান রাইটস সোসাইটি বাংলাদেশ', home: 'হোম', nav: 'প্রধান মেনু'
    },
    en: {
      notConnected: 'Thank you. This form is not connected to a server yet, so nothing was sent. Please use the contact details on this page.',
      required: 'Please fill in the fields marked with *.',
      toggle: 'বাংলা', toggleLabel: 'বাংলায় দেখুন', toggleLang: 'bn',
      title: 'Search Human Rights Society Bangladesh', home: 'Home', nav: 'Main menu'
    }
  };

  var nodes = document.querySelectorAll('[data-i18n]');
  var original = new Map();
  nodes.forEach(function (el) { original.set(el, el.textContent); });

  var toggleBtn = document.querySelector('.lang-toggle');
  var current = 'bn';

  function setLang(lang) {
    current = lang;
    nodes.forEach(function (el) {
      var key = el.getAttribute('data-i18n');
      el.textContent = (lang === 'en' && EN[key]) ? EN[key] : original.get(el);
    });
    var m = MSG[lang];
    document.documentElement.lang = lang;
    document.title = m.title;
    toggleBtn.textContent = m.toggle;
    toggleBtn.setAttribute('lang', m.toggleLang);
    toggleBtn.setAttribute('aria-label', m.toggleLabel);
    document.querySelector('.brand').setAttribute('aria-label', m.home);
    document.getElementById('site-nav').setAttribute('aria-label', m.nav);
    document.querySelectorAll('.form-status').forEach(function (s) { s.textContent = ''; });
    try { localStorage.setItem('lang', lang); } catch (e) { /* storage unavailable */ }
  }

  toggleBtn.addEventListener('click', function () {
    setLang(current === 'bn' ? 'en' : 'bn');
  });

  var saved = null;
  try { saved = localStorage.getItem('lang'); } catch (e) { /* ignore */ }
  if (saved === 'en') setLang('en');

  /* ---------- Mobile menu ---------- */
  var navToggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('site-nav');
  navToggle.addEventListener('click', function () {
    var open = nav.classList.toggle('open');
    navToggle.setAttribute('aria-expanded', String(open));
  });
  nav.addEventListener('click', function (e) {
    if (e.target.tagName === 'A') {
      nav.classList.remove('open');
      navToggle.setAttribute('aria-expanded', 'false');
    }
  });

  /* ---------- Forms (front-end only) ----------
   * No data is sent anywhere. Connect these forms to a real service
   * (e.g. a form backend or your own server) before going live.
   */
  function handleForm(form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var status = form.querySelector('.form-status');
      var ok = true;
      form.querySelectorAll('[required]').forEach(function (field) {
        var empty = !field.value.trim();
        field.setAttribute('aria-invalid', String(empty));
        var err = field.getAttribute('aria-describedby') && document.getElementById(field.getAttribute('aria-describedby'));
        if (err) err.hidden = !empty;
        if (empty && ok) { field.focus(); ok = false; }
      });
      status.textContent = ok ? MSG[current].notConnected : MSG[current].required;
      if (ok) form.reset();
    });
  }
  document.querySelectorAll('form').forEach(handleForm);

  document.getElementById('year').textContent = new Date().getFullYear();
})();
