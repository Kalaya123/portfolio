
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
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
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
    if (grid) {
      grid.innerHTML = '<div class="empty">Supabase configuration could not be loaded.</div>';
    }
    if (submit) submit.disabled = true;
    return;
  }

  const client = window.supabase.createClient(
    window.ZUNOVEX_SUPABASE_URL,
    window.ZUNOVEX_SUPABASE_PUBLISHABLE_KEY
  );

  let jobs = [];

  // Search filters are applied only when Search Jobs is clicked.
  let activeFilters = {
    keyword: '',
    country: '',
    location: '',
    category: ''
  };

  function render() {
    const rows = jobs.filter(job => {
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

      return (
        (!activeFilters.keyword ||
          searchableText.includes(activeFilters.keyword)) &&

        (!activeFilters.country ||
          normalise(job.country).includes(activeFilters.country)) &&

        (!activeFilters.location ||
          normalise(job.job_location).includes(activeFilters.location)) &&

        (!activeFilters.category ||
          normalise(job.category) === activeFilters.category)
      );
    });

    if (count) {
      count.textContent =
        rows.length + ' approved job' + (rows.length === 1 ? '' : 's');
    }

    if (!grid) return;

    if (!rows.length) {
      grid.innerHTML =
        '<div class="empty">No matching approved jobs found. Try another search.</div>';
      return;
    }

    grid.innerHTML = rows.map(job => {
      const applicationLink = urlOK(job.application_url);
      const companyWebsite = urlOK(job.company_website);
      const email = clean(job.application_email);

      // Apply Now: application URL first; Gmail compose if only email exists.
      const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

      const gmailLink = validEmail
        ? 'https://mail.google.com/mail/?view=cm&fs=1&to=' +
          encodeURIComponent(email)
        : '';

      const applyDestination = applicationLink || gmailLink;

      const applyButton = applyDestination
        ? `<a class="btn" href="${esc(applyDestination)}" target="_blank" rel="noopener noreferrer">Apply Now</a>`
        : '';

      const tags = [
        job.country,
        job.job_location,
        job.category,
        job.job_type,
        job.work_mode
      ].filter(Boolean)
        .map(value => `<span class="tag">${esc(value)}</span>`)
        .join('');

      return `
        <article class="card">
          <h3>${esc(job.job_title)}</h3>

          <div class="muted">
            ${esc(job.company_name)}
          </div>

          ${companyWebsite
            ? `<p><a href="${esc(companyWebsite)}" target="_blank" rel="noopener noreferrer">Open website</a></p>`
            : ''}

          <div class="tags">${tags}</div>

          ${job.salary_text ? `<p><strong>Salary:</strong> ${esc(job.salary_text)}</p>` : ''}

          <div class="desc">${esc(job.description)}</div>

          ${job.requirements
            ? `<p class="desc"><strong>Requirements</strong><br>${esc(job.requirements)}</p>`
            : ''}

          <div class="cardfoot">
            <small class="muted">Posted ${job.created_at ? new Date(job.created_at).toLocaleDateString() : 'recently'}</small>
            ${applyButton}
          </div>
        </article>`;
    }).join('');
  }

  function applySearch() {
    activeFilters = {
      keyword: normalise($('q')?.value),
      country: normalise($('country')?.value),
      location: normalise($('location-filter')?.value),
      category: normalise($('category')?.value)
    };

    render();
  }

  function clearSearch() {
    ['q', 'country', 'location-filter', 'category'].forEach(id => {
      const field = $(id);
      if (field) field.value = '';
    });

    activeFilters = {
      keyword: '',
      country: '',
      location: '',
      category: ''
    };

    render();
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

      if (count) count.textContent = 'Unable to load jobs';

      if (grid) {
        grid.innerHTML =
          '<div class="empty">Job listings could not be loaded. Please try again later.</div>';
      }

      msg(
        $('job-message'),
        'Could not connect to the job listings: ' + error.message,
        'err'
      );
    }
  }

  // Search button: apply the selected filters.
  const searchButton = $('jobs-search-button');
  if (searchButton) {
    searchButton.addEventListener('click', applySearch);
  }

  // Clear button: reset all available search fields.
  const clearButton = $('jobs-clear-button');
  if (clearButton) {
    clearButton.addEventListener('click', clearSearch);
  }

  // Allow Enter in the keyword field to run the search.
  const keywordField = $('q');
  if (keywordField) {
    keywordField.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        applySearch();
      }
    });
  }

  if (form) {
    form.addEventListener('submit', async event => {
      event.preventDefault();
      hide($('submit-message'));

      const email = clean($('application-email')?.value);
      const applicationUrl = clean($('application-url')?.value);
      const companyWebsite = clean($('company-website')?.value);
      const selectedCategory = clean($('job-category')?.value);

      if (!email && !applicationUrl) {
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

      if (applicationUrl && !urlOK(applicationUrl)) {
        msg(
          $('submit-message'),
          'Application link must begin with http:// or https://.',
          'err'
        );
        return;
      }

      if (companyWebsite && !urlOK(companyWebsite)) {
        msg(
          $('submit-message'),
          'Company website must begin with http:// or https://.',
          'err'
        );
        return;
      }

      const record = {
        job_title: clean($('job-title')?.value),
        company_name: clean($('company-name')?.value),
        country: clean($('job-country')?.value),
        job_location: clean($('job-location')?.value) || null,
        category: selectedCategory || null,
        job_type: clean($('job-type')?.value) || null,
        work_mode: clean($('work-mode')?.value) || null,
        salary_text: clean($('salary')?.value) || null,
        description: clean($('description')?.value),
        requirements: clean($('requirements')?.value) || null,
        application_email: email || null,
        application_url: applicationUrl || null,
        company_website: companyWebsite || null,
        status: 'pending'
      };

      submit.disabled = true;
      submit.textContent = 'Submitting…';

      try {
        // Save the job and retrieve its ID for the email notification.
        const { data, error } = await client
          .from('job_listings')
          .insert([record])
          .select('id')
          .single();

        if (error) throw error;

        // The job is saved successfully. Send notifications separately.
        let notificationWarning = '';

        if (email) {
          try {
            const { error: notificationError } =
              await client.functions.invoke('smart-worker', {
                body: {
                  event: 'job_submission_received',
                  submission_id: data.id
                }
              });

            if (notificationError) {
              console.error(
  'Job email notification failed:',
  notificationError
);

console.error(
  'Email error details:',
  await notificationError.context?.text?.()
);
              notificationWarning =
                ' The job was saved, but email notifications could not be sent.';
            }
          } catch (notificationError) {
            console.error(
              'Job email notification failed:',
              notificationError
            );
            notificationWarning =
              ' The job was saved, but email notifications could not be sent.';
          }
        } else {
          notificationWarning =
            ' No application email was provided, so email notifications were not sent.';
        }

        form.reset();

        msg(
          $('submit-message'),
          'Thank you. Your job submission has been received and is Pending manual review. It will appear publicly only after approval.' +
            notificationWarning,
          'ok'
        );
      } catch (error) {
        console.error(error);

        msg(
          $('submit-message'),
          'Submission failed: ' + error.message,
          'err'
        );
      } finally {
        submit.disabled = false;
        submit.textContent = 'Submit Job for Review';
      }
    });
  }

  load();
})();


