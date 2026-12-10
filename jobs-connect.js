

/* Zunovex Global Jobs: public listing, search and employer submissions */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const grid = $('job-grid');
  const count = $('job-count');
  const form = $('job-form');
  const submit = $('submit-button');

  const clean = value => String(value ?? '').trim();
  const normalise = value => clean(value).toLocaleLowerCase();

  const msg = (el, text, kind) => {
    if (!el) return;
    el.textContent = text;
    el.className = 'notice ' + kind;
  };

  const hide = el => {
    if (!el) return;
    el.textContent = '';
    el.className = 'notice';
  };

  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));

  const urlOK = value => {
    if (!value) return '';
    try {
      const url = new URL(value);
      return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
    } catch {
      return '';
    }
  };

  if (!window.supabase ||
      !window.ZUNOVEX_SUPABASE_URL ||
      !window.ZUNOVEX_SUPABASE_PUBLISHABLE_KEY) {
    if (grid) grid.innerHTML = '<div class="empty">Supabase configuration could not be loaded.</div>';
    if (submit) submit.disabled = true;
    return;
  }

  const client = window.supabase.createClient(
    window.ZUNOVEX_SUPABASE_URL,
    window.ZUNOVEX_SUPABASE_PUBLISHABLE_KEY
  );

  let jobs = [];

  function render() {
    const keyword = normalise($('q').value);
    const country = normalise($('country').value);
    const location = normalise($('location-filter').value);
    const category = normalise($('category').value);

    const rows = jobs.filter(job => {
      // Search across all relevant job information.
      const searchableText = [
        job.job_title,
        job.company_name,
        job.country,
        job.job_location,
        job.category,
        job.job_type,
        job.work_mode,
        job.salary_text,
        job.description,
        job.requirements
      ].map(normalise).join(' ');

      return (!keyword || searchableText.includes(keyword)) &&
        (!country || normalise(job.country).includes(country)) &&
        (!location || normalise(job.job_location).includes(location)) &&
        (!category || normalise(job.category) === category);
    });

    count.textContent = rows.length + ' approved job' + (rows.length === 1 ? '' : 's');

    if (!rows.length) {
      grid.innerHTML = '<div class="empty">No matching approved jobs found. Try another search.</div>';
      return;
    }

    grid.innerHTML = rows.map(job => {
      const applicationLink = urlOK(job.application_url);
      const companyWebsite = urlOK(job.company_website);
      const email = clean(job.application_email);

      const applyButton = applicationLink
        ? `<a class="btn" href="${esc(applicationLink)}" target="_blank" rel="noopener noreferrer">Apply Now</a>`
        : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
          ? `<a class="btn" href="mailto:${esc(email)}">Apply Now</a>`
          : '';

      const tags = [
        job.country, job.job_location, job.category, job.job_type, job.work_mode
      ].filter(Boolean).map(value => `<span class="tag">${esc(value)}</span>`).join('');

      return `
        <article class="card">
          <h3>${esc(job.job_title)}</h3>
          <div class="muted">
            ${companyWebsite
              ? `<a href="${esc(companyWebsite)}" target="_blank" rel="noopener noreferrer">${esc(job.company_name)}</a>`
              : esc(job.company_name)}
          </div>
          <div class="tags">${tags}</div>
          ${job.salary_text ? `<p><strong>Salary:</strong> ${esc(job.salary_text)}</p>` : ''}
          <div class="desc">${esc(job.description)}</div>
          ${job.requirements ? `<p class="desc"><strong>Requirements</strong><br>${esc(job.requirements)}</p>` : ''}
          <div class="cardfoot">
            <small class="muted">Posted ${job.created_at ? new Date(job.created_at).toLocaleDateString() : 'recently'}</small>
            ${applyButton}
          </div>
        </article>`;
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

      jobs = (data || []).filter(job =>
        !job.expires_at || new Date(job.expires_at) > new Date()
      );

      render();
    } catch (error) {
      console.error(error);
      count.textContent = 'Unable to load jobs';
      grid.innerHTML = '<div class="empty">Job listings could not be loaded. Please try again later.</div>';
      msg($('job-message'), 'Could not connect to the job listings: ' + error.message, 'err');
    }
  }

  ['q', 'location-filter'].forEach(id => {
    $(id).addEventListener('input', render);
    $(id).addEventListener('change', render);
  });

  ['country', 'category'].forEach(id => {
    $(id).addEventListener('change', render);
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    hide($('submit-message'));

    const email = clean($('application-email').value);
    const applicationUrl = clean($('application-url').value);
    const companyWebsite = clean($('company-website').value);
    const selectedCategory = clean($('job-category').value);

    if (!email && !applicationUrl) {
      msg($('submit-message'), 'Please provide an application email or application link.', 'err');
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      msg($('submit-message'), 'Enter a valid application email.', 'err');
      return;
    }
    if (applicationUrl && !urlOK(applicationUrl)) {
      msg($('submit-message'), 'Application link must begin with http:// or https://.', 'err');
      return;
    }
    if (companyWebsite && !urlOK(companyWebsite)) {
      msg($('submit-message'), 'Company website must begin with http:// or https://.', 'err');
      return;
    }

    const record = {
      job_title: clean($('job-title').value),
      company_name: clean($('company-name').value),
      country: clean($('job-country').value),
      job_location: clean($('job-location').value) || null,
      category: selectedCategory || null,
      job_type: clean($('job-type').value) || null,
      work_mode: clean($('work-mode').value) || null,
      salary_text: clean($('salary').value) || null,
      description: clean($('description').value),
      requirements: clean($('requirements').value) || null,
      application_email: email || null,
      application_url: applicationUrl || null,
      company_website: companyWebsite || null,
      status: 'pending'
    };

    submit.disabled = true;
    submit.textContent = 'Submitting…';

    try {
      const { error } = await client.from('job_listings').insert([record]);
      if (error) throw error;

      form.reset();
      msg(
        $('submit-message'),
        'Thank you. Your job submission has been received and is Pending manual review. It will appear publicly only after approval.',
        'ok'
      );
    } catch (error) {
      console.error(error);
      msg($('submit-message'), 'Submission failed: ' + error.message, 'err');
    } finally {
      submit.disabled = false;
      submit.textContent = 'Submit Job for Review';
    }
  });

  load();
})();
