
/* Zunovex Global Jobs: public listing, search and employer submissions */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const grid = $('job-grid');
  const count = $('job-count');
  const form = $('job-form');
  const submit = $('submit-button');

  const msg = (el, text, kind) => {
    el.textContent = text;
    el.className = 'notice ' + kind;
  };

  const hide = el => {
    el.textContent = '';
    el.className = 'notice';
  };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

  const urlOK = s => {
    if (!s) return '';
    try {
      const u = new URL(s);
      return ['https:', 'http:'].includes(u.protocol) ? u.href : '';
    } catch {
      return '';
    }
  };

  if (
    !window.supabase ||
    !window.ZUNOVEX_SUPABASE_URL ||
    !window.ZUNOVEX_SUPABASE_PUBLISHABLE_KEY
  ) {
    grid.innerHTML =
      '<div class="empty">Supabase configuration could not be loaded.</div>';
    submit.disabled = true;
    return;
  }

  const client = window.supabase.createClient(
    window.ZUNOVEX_SUPABASE_URL,
    window.ZUNOVEX_SUPABASE_PUBLISHABLE_KEY
  );

  let jobs = [];

  function render() {
    const q = $('q').value.trim().toLowerCase();
    const c = $('country').value.trim().toLowerCase();
    const cat = $('category').value.trim().toLowerCase();

    const rows = jobs.filter(j =>
      (`${j.job_title || ''} ${j.company_name || ''} ${j.description || ''}`)
        .toLowerCase().includes(q) &&
      (`${j.country || ''} ${j.job_location || ''}`)
        .toLowerCase().includes(c) &&
      String(j.category || '').toLowerCase().includes(cat)
    );

    count.textContent =
      rows.length + ' approved job' + (rows.length === 1 ? '' : 's');

    if (!rows.length) {
      grid.innerHTML =
        '<div class="empty">No matching approved jobs found. Try another search.</div>';
      return;
    }

    grid.innerHTML = rows.map(j => {
      const app = urlOK(j.application_url);
      const web = urlOK(j.company_website);
      const email = String(j.application_email || '').trim();

      const apply = app
        ? `<a class="btn" href="${esc(app)}" target="_blank" rel="noopener noreferrer">Apply Now</a>`
        : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
          ? `<a class="btn" href="mailto:${esc(email)}">Apply Now</a>`
          : '';

      const tags = [
        j.country,
        j.job_location,
        j.category,
        j.job_type,
        j.work_mode
      ].filter(Boolean)
        .map(x => `<span class="tag">${esc(x)}</span>`)
        .join('');

      return `
        <article class="card">
          <h3>${esc(j.job_title)}</h3>

          <div class="muted">
            ${web
              ? `<a href="${esc(web)}" target="_blank" rel="noopener noreferrer">${esc(j.company_name)}</a>`
              : esc(j.company_name)}
          </div>

          <div class="tags">${tags}</div>

          ${j.salary_text
            ? `<p><strong>Salary:</strong> ${esc(j.salary_text)}</p>`
            : ''}

          <div class="desc">${esc(j.description)}</div>

          ${j.requirements
            ? `<p class="desc"><strong>Requirements</strong><br>${esc(j.requirements)}</p>`
            : ''}

          <div class="cardfoot">
            <small class="muted">
              Posted ${j.created_at
                ? new Date(j.created_at).toLocaleDateString()
                : 'recently'}
            </small>
            ${apply}
          </div>
        </article>
      `;
    }).join('');
  }

  async function load() {
    try {
      const { data, error } = await client
        .from('job_listings')
        .select('*')
        .eq('status', 'approved')
        .order('created_at', { ascending: false });

      if (error) throw error;

      jobs = (data || []).filter(j =>
        !j.expires_at || new Date(j.expires_at) > new Date()
      );

      render();
    } catch (e) {
      console.error(e);
      count.textContent = 'Unable to load jobs';
      grid.innerHTML =
        '<div class="empty">Job listings could not be loaded. Please try again later.</div>';

      msg(
        $('job-message'),
        'Could not connect to the job listings: ' + e.message,
        'err'
      );
    }
  }

  ['q', 'country', 'category'].forEach(id => {
    $(id).addEventListener('input', render);
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    hide($('submit-message'));

    const email = $('application-email').value.trim();
    const app = $('application-url').value.trim();
    const website = $('company-website').value.trim();

    if (!email && !app) {
      msg(
        $('submit-message'),
        'Please provide an application email or application link.',
        'err'
      );
      return;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      msg($('submit-message'), 'Enter a valid application email.', 'err');
      return;
    }

    if (app && !urlOK(app)) {
      msg(
        $('submit-message'),
        'Application link must begin with http:// or https://.',
        'err'
      );
      return;
    }

    if (website && !urlOK(website)) {
      msg(
        $('submit-message'),
        'Company website must begin with http:// or https://.',
        'err'
      );
      return;
    }

    const record = {
      job_title: $('job-title').value.trim(),
      company_name: $('company-name').value.trim(),
      country: $('job-country').value.trim(),
      job_location: $('job-location').value.trim() || null,
      category: $('job-category').value.trim() || null,
      job_type: $('job-type').value || null,
      work_mode: $('work-mode').value || null,
      salary_text: $('salary').value.trim() || null,
      description: $('description').value.trim(),
      requirements: $('requirements').value.trim() || null,
      application_email: email || null,
      application_url: app || null,
      company_website: website || null,
      status: 'pending'
    };

    submit.disabled = true;
    submit.textContent = 'Submitting…';

    try {
      const { error } = await client
        .from('job_listings')
        .insert([record]);

      if (error) throw error;

      form.reset();

      msg(
        $('submit-message'),
        'Thank you. Your job submission has been received and is Pending manual review. It will appear publicly only after approval.',
        'ok'
      );
    } catch (e) {
      console.error(e);
      msg($('submit-message'), 'Submission failed: ' + e.message, 'err');
    } finally {
      submit.disabled = false;
      submit.textContent = 'Submit Job for Review';
    }
  });

  load();
})();
