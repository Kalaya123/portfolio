/* Zunovex public directory: pending submissions + approved public listings. */
(function () {
  'use strict';

  const BUCKET = 'business-images';
  const MAX_BYTES = 5 * 1024 * 1024;
  const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
  const config = window.ZUNOVEX_SUPABASE_URL && window.ZUNOVEX_SUPABASE_PUBLISHABLE_KEY;

  if (!window.supabase || !config) {
    console.error('Zunovex: Supabase library or public configuration is missing.');
    return;
  }

  const client = window.supabase.createClient(
    window.ZUNOVEX_SUPABASE_URL,
    window.ZUNOVEX_SUPABASE_PUBLISHABLE_KEY
  );

  const byId = id => document.getElementById(id);
  const value = id => (byId(id)?.value || '').trim();

  function categorySlug(category) {
    const s = String(category || '').toLowerCase();

    if (s.includes('technology') || s.includes('digital')) return 'digital';
    if (s.includes('food') || s.includes('café') || s.includes('cafe') || s.includes('hospitality')) return 'food';
    if (s.includes('retail') || s.includes('shop')) return 'retail';
    if (s.includes('clean') || s.includes('home') || s.includes('repair') || s.includes('local')) return 'local';
    if (s.includes('health') || s.includes('beauty') || s.includes('wellness')) return 'health';
    if (s.includes('education') || s.includes('training') || s.includes('coach')) return 'education';
    if (s.includes('professional') || s.includes('financial')) return 'professional';
    if (s.includes('creative') || s.includes('media') || s.includes('marketing')) return 'creative';
    if (s.includes('travel') || s.includes('event')) return 'travel';

    return 'other';
  }

  function countryKey(country) {
    return String(country || '').trim().toLocaleLowerCase().replace(/\s+/g, ' ');
  }

  function countrySlug(country) {
    const s = countryKey(country);

    if (!s) return 'global';
    if (s === 'malaysia') return 'malaysia';

    if (['united kingdom', 'uk', 'great britain', 'britain'].includes(s)) {
      return 'uk';
    }

    if (['united states', 'united states of america', 'usa', 'us'].includes(s)) {
      return 'us';
    }

    if (['online', 'global', 'worldwide'].includes(s)) {
      return 'global';
    }

    return 'country:' + s;
  }

  function validHttpsUrl(raw) {
    if (!raw) return '';

    try {
      const url = new URL(raw);
      return url.protocol === 'https:' ? url.href : '';
    } catch (_) {
      return '';
    }
  }

  function fileError(file, label) {
    if (!file) return '';

    if (!ALLOWED_TYPES.has(file.type)) {
      return label + ' must be JPG, PNG or WebP.';
    }

    if (file.size > MAX_BYTES) {
      return label + ' must be 5 MB or smaller.';
    }

    return '';
  }

  function extension(file) {
    return file.type === 'image/png'
      ? 'png'
      : file.type === 'image/webp'
        ? 'webp'
        : 'jpg';
  }

  async function imageUrl(path) {
    if (!path) return '';

    const external = validHttpsUrl(path);
    if (external) return external;

    const { data, error } = await client.storage
      .from(BUCKET)
      .createSignedUrl(path, 60 * 60);

    return error ? '' : data?.signedUrl || '';
  }

  function addText(parent, tag, text, className) {
    const el = document.createElement(tag);

    if (className) el.className = className;

    el.textContent = text || '';
    parent.appendChild(el);

    return el;
  }

  // A paid benefit is active only while its expiry date is in the future.
  // A null expiry keeps manually assigned legacy placements active.
  function isBenefitActive(flag, expiryValue) {
    if (flag !== true) return false;
    if (!expiryValue) return true;

    const expiry = new Date(expiryValue).getTime();
    return Number.isFinite(expiry) && expiry > Date.now();
  }

  function addBenefitBadge(parent, label, className, styleText) {
    const badge = addText(parent, 'span', label, className);
    badge.style.cssText = styleText;
    return badge;
  }

  function makeCard(row, logoUrl, photoUrl) {
    const article = document.createElement('article');

    article.className = 'directory-card';
    article.dataset.category = categorySlug(row.category);
    article.dataset.country = countrySlug(row.country);

    article.dataset.search = [
      row.business_name,
      row.category,
      row.country,
      row.region,
      row.service_area,
      row.description
    ].filter(Boolean).join(' ').toLocaleLowerCase();

    const image = logoUrl || photoUrl;

    if (image) {
      const img = document.createElement('img');

      img.src = image;
      img.alt = (row.business_name || 'Business') + ' image';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.style.cssText = 'width:100%;height:150px;object-fit:cover;border-radius:12px';

      article.appendChild(img);
    }

    // BUSINESS PLUS MEMBER LABEL
    if (row.business_plus_expires_at &&
        new Date(row.business_plus_expires_at).getTime() > Date.now()) {
      addBenefitBadge(
        article,
        'BUSINESS PLUS MEMBER',
        'directory-business-plus-badge',
        'display:inline-flex;align-self:flex-start;margin:0 0 8px;padding:5px 10px;' +
        'border-radius:999px;background:#E3F6FF;color:#0A1F44;' +
        'border:1px solid #00D9FF;font-size:11px;font-weight:800;letter-spacing:.04em'
      );
    }

    // FEATURED BUSINESS LABEL — hide automatically after expiry.
    if (isBenefitActive(row.is_featured, row.featured_expires_at)) {
      addBenefitBadge(
        article,
        'FEATURED BUSINESS',
        'directory-featured-badge',
        'display:inline-flex;align-self:flex-start;margin:0 0 8px;padding:5px 10px;' +
        'border-radius:999px;background:#00D9FF;color:#0A1F44;' +
        'font-size:11px;font-weight:800;letter-spacing:.04em'
      );
    }

    // SPONSORED BUSINESS LABEL — hide automatically after expiry.
    if (isBenefitActive(row.is_sponsored, row.sponsored_expires_at)) {
      addBenefitBadge(
        article,
        'SPONSORED',
        'directory-sponsored-badge',
        'display:inline-flex;align-self:flex-start;margin:0 0 8px;padding:5px 10px;' +
        'border-radius:999px;background:#0A1F44;color:#FFFFFF;' +
        'font-size:11px;font-weight:800;letter-spacing:.04em'
      );
    }

    addText(article, 'span', row.category, 'directory-pill');
    addText(article, 'h3', row.business_name);

    if (row.description) {
      addText(article, 'p', row.description);
    }

    const location = [
      row.country,
      row.region,
      row.service_area
    ].filter(Boolean).join(' · ');

    if (location) {
      addText(article, 'div', location, 'directory-meta');
    }

    if (row.phone) {
      addText(article, 'p', 'Phone: ' + row.phone);
    }

    if (row.business_email) {
      addText(article, 'p', 'Email: ' + row.business_email);
    }

    const website = validHttpsUrl(row.website || '');

    if (website) {
      const link = document.createElement('a');

      link.className = 'project-link';
      link.href = website;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Visit website ↗';

      article.appendChild(link);
    }

    const profileLink = document.createElement('a');

    profileLink.className = 'project-link';
    profileLink.href =
      'business-profile.html?id=' + encodeURIComponent(row.id);
    profileLink.textContent = 'View Business Profile →';

    article.appendChild(profileLink);

    return article;
  }

  function ensureCountryOptions(rows) {
    const selects = [
      byId('directory-country'),
      byId('directory-country-page')
    ].filter(Boolean);

    const countries = [
      ...new Set(
        rows.map(row => String(row.country || '').trim()).filter(Boolean)
      )
    ].sort((a, b) => a.localeCompare(b));

    selects.forEach(select => {
      const existing = new Set(
        [...select.options].map(option => option.value)
      );

      countries.forEach(country => {
        const key = countrySlug(country);

        if (existing.has(key)) return;

        const option = document.createElement('option');
        option.value = key;
        option.textContent = country;

        select.appendChild(option);
        existing.add(key);
      });
    });
  }

  function runFilters(suffix) {
    const search = byId('directory-search' + suffix);
    const category = byId('directory-category' + suffix);
    const country = byId('directory-country' + suffix);

    const grid = byId(
      suffix ? 'directory-grid-page' : 'directory-grid'
    );

    const empty = byId(
      suffix ? 'directory-empty-page' : 'directory-empty'
    );

    if (!search || !category || !country || !grid) return;

    const q = search.value.trim().toLocaleLowerCase();
    const cards = [...grid.querySelectorAll('.directory-card')];

    let shown = 0;

    cards.forEach(card => {
      const matches =
        (!q || (
          (card.dataset.search || '') + ' ' +
          card.textContent.toLocaleLowerCase()
        ).includes(q)) &&
        (category.value === 'all' ||
          card.dataset.category === category.value) &&
        (country.value === 'all' ||
          card.dataset.country === country.value);

      card.style.display = matches ? 'flex' : 'none';

      if (matches) shown++;
    });

    if (empty) {
      empty.style.display = shown ? 'none' : 'block';
    }
  }

  function wireFilters() {
    ['', '-page'].forEach(suffix => {
      const search = byId('directory-search' + suffix);
      const category = byId('directory-category' + suffix);
      const country = byId('directory-country' + suffix);

      if (!search || !category || !country) return;

      ['input', 'change'].forEach(eventName => {
        search.addEventListener(eventName, () => runFilters(suffix));
        category.addEventListener(eventName, () => runFilters(suffix));
        country.addEventListener(eventName, () => runFilters(suffix));
      });

      search.addEventListener('keydown', event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          runFilters(suffix);
        }
      });
    });

    const button = byId('directory-search-page-button');

    if (button) {
      button.addEventListener('click', () => runFilters('-page'));
    }
  }

  async function loadApproved() {
    const { data, error } = await client
      .from('approved_businesses')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Zunovex directory load failed:', error);

      [
        byId('directory-empty'),
        byId('directory-empty-page')
      ].filter(Boolean).forEach(el => {
        el.style.display = 'block';

        const p = el.querySelector('p');

        if (p) {
          p.textContent = 'The directory could not load right now. Please refresh the page later.';
        }
      });

      return;
    }

    const rows = data || [];

    ensureCountryOptions(rows);

    const cards = await Promise.all(
      rows.map(async row => {
        const [logo, photo] = await Promise.all([
          imageUrl(row.logo_path),
          imageUrl(row.photo_path)
        ]);

        return makeCard(row, logo, photo);
      })
    );

    // Display all approved businesses in the normal directory.
    [
      {
        grid: byId('directory-grid'),
        empty: byId('directory-empty'),
        suffix: ''
      },
      {
        grid: byId('directory-grid-page'),
        empty: byId('directory-empty-page'),
        suffix: '-page'
      }
    ].forEach(target => {
      if (!target.grid) return;

      target.grid.replaceChildren(
        ...cards.map(card => card.cloneNode(true))
      );

      if (target.empty) {
        target.empty.style.display = cards.length ? 'none' : 'block';
      }

      runFilters(target.suffix);
    });

    // Display only approved, currently active Featured businesses.
    const featuredGrid = byId('featured-business-grid');
    const featuredEmpty = byId('featured-business-empty');

    if (featuredGrid) {
      const featuredCards = cards.filter((card, index) =>
        isBenefitActive(
          rows[index]?.is_featured,
          rows[index]?.featured_expires_at
        )
      );

      featuredGrid.replaceChildren(
        ...featuredCards.map(card => card.cloneNode(true))
      );

      if (featuredEmpty) {
        featuredEmpty.style.display = featuredCards.length ? 'none' : 'block';
      }
    }

    await loadBusinessSpotlights(rows);
  }

  // PUBLIC BUSINESS SPOTLIGHT ARTICLES
  // Only published articles belonging to approved businesses are displayed.
  async function loadBusinessSpotlights(approvedRows) {
    const section = byId('business-spotlight');
    const grid = byId('business-spotlight-grid');
    const articleView = byId('spotlight-article-view');
    const articleContent = byId('spotlight-article-content');

    if (!section || !grid) return;

    const approvedById = new Map(
      (approvedRows || []).map(row => [String(row.id), row])
    );

    const { data, error } = await client
      .from('business_spotlights')
      .select('id,business_id,title,slug,excerpt,article_body,cover_image_path,published_at')
      .eq('status', 'published')
      .order('published_at', { ascending: false });

    if (error) {
      console.error('Zunovex Business Spotlight load failed:', error);
      section.hidden = true;
      return;
    }

    const articles = (data || []).filter(item =>
      item && approvedById.has(String(item.business_id))
    );

    if (!articles.length) {
      section.hidden = true;

      if (articleView) {
        articleView.hidden = true;
      }

      return;
    }

    section.hidden = false;

    function openArticle(item, business) {
      if (!articleView || !articleContent) return;

      articleContent.replaceChildren();

      const heading = document.createElement('h1');
      heading.textContent = item.title || 'Business Spotlight';
      articleContent.appendChild(heading);

      const businessName = document.createElement('p');
      businessName.className = 'spotlight-business-name';
      businessName.textContent = business.business_name || 'Featured business';
      articleContent.appendChild(businessName);

      if (item.excerpt) {
        const excerpt = document.createElement('p');
        excerpt.className = 'spotlight-article-excerpt';
        excerpt.textContent = item.excerpt;
        articleContent.appendChild(excerpt);
      }

      const body = document.createElement('div');
      body.className = 'spotlight-article-body';
      body.textContent = item.article_body || '';
      articleContent.appendChild(body);

      if (item.cover_image_path) {
        imageUrl(item.cover_image_path).then(url => {
          if (!url || !articleContent.isConnected) return;

          const cover = document.createElement('img');
          cover.className = 'spotlight-article-cover';
          cover.src = url;
          cover.alt = (item.title || 'Business Spotlight') + ' cover image';
          cover.loading = 'lazy';
          cover.referrerPolicy = 'no-referrer';

          articleContent.insertBefore(cover, body);
        });
      }

      const businessLink = document.createElement('a');
      businessLink.className = 'project-link';
      businessLink.href =
        'business-profile.html?id=' + encodeURIComponent(business.id);
      businessLink.textContent = 'View business profile →';
      articleContent.appendChild(businessLink);

      articleView.hidden = false;
      section.hidden = true;

      articleView.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });

      if (item.slug) {
        history.replaceState(
          null,
          '',
          '#spotlight/' + encodeURIComponent(item.slug)
        );
      }
    }

    const cards = await Promise.all(
      articles.map(async item => {
        const business = approvedById.get(String(item.business_id));
        const card = document.createElement('article');

        card.className = 'spotlight-card';

        if (item.cover_image_path) {
          const coverUrl = await imageUrl(item.cover_image_path);

          if (coverUrl) {
            const img = document.createElement('img');
            img.src = coverUrl;
            img.alt = (item.title || 'Business Spotlight') + ' cover image';
            img.loading = 'lazy';
            img.referrerPolicy = 'no-referrer';

            card.appendChild(img);
          }
        }

        addText(
          card,
          'p',
          business.business_name || 'Featured business',
          'spotlight-business-name'
        );

        addText(
          card,
          'h3',
          item.title || 'Business Spotlight'
        );

        if (item.excerpt) {
          addText(card, 'p', item.excerpt);
        }

        const link = document.createElement('a');

        link.className = 'spotlight-read-link';
        link.href = item.slug
          ? '#spotlight/' + encodeURIComponent(item.slug)
          : '#business-spotlight';
        link.textContent = 'Read Article →';

        link.addEventListener('click', event => {
          event.preventDefault();
          openArticle(item, business);
        });

        card.appendChild(link);

        return card;
      })
    );

    grid.replaceChildren(...cards);

    const backLink = byId('spotlight-back-link');

    if (backLink) {
      backLink.addEventListener('click', event => {
        event.preventDefault();

        articleView.hidden = true;
        section.hidden = false;

        history.replaceState(null, '', '#business-spotlight');

        section.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });
      });
    }
  }

  function setupSubmission() {
    const form = byId('directory-add-submit-form');

    if (!form) return;

    const logoPicker = byId('add-logo-file');
    const photoPicker = byId('add-photo-files');

    if (photoPicker) photoPicker.multiple = false;
    if (logoPicker) logoPicker.multiple = false;

    if (logoPicker) {
      logoPicker.addEventListener('change', () => {
        const name = byId('add-logo-file-name');

        if (name) {
          name.textContent =
            logoPicker.files?.[0]?.name || 'No logo file selected.';
        }
      });
    }

    if (photoPicker) {
      photoPicker.addEventListener('change', () => {
        const name = byId('add-photo-file-names');

        if (name) {
          name.textContent =
            photoPicker.files?.[0]?.name || 'No photo file selected.';
        }
      });
    }

    form.addEventListener('submit', async event => {
      event.preventDefault();

      const button = form.querySelector('button[type="submit"]');
      const note = form.querySelector('.directory-submit-note');

      if (!button || !note) return;

      const logoFile = logoPicker?.files?.[0] || null;
      const photoFile = photoPicker?.files?.[0] || null;

      const logoRaw = value('add-logo-url');

      const photoRaw = value('add-photo-urls')
        .split(/\r?\n/)
        .map(s => s.trim())
        .filter(Boolean)[0] || '';

      const logoUrl = validHttpsUrl(logoRaw);
      const photoUrl = validHttpsUrl(photoRaw);

      if ((!logoFile && !logoRaw) || (!photoFile && !photoRaw)) {
        note.textContent =
          'Please provide one company logo and one business photo. Upload a file or enter a public HTTPS image URL for each.';

        note.style.color = '#B42318';
        return;
      }

      if (logoRaw && !logoFile && !logoUrl) {
        note.textContent =
          'The logo image URL must be a valid HTTPS address.';

        note.style.color = '#B42318';
        return;
      }

      if (photoRaw && !photoFile && !photoUrl) {
        note.textContent =
          'The business photo URL must be a valid HTTPS address.';

        note.style.color = '#B42318';
        return;
      }

      const validation =
        fileError(logoFile, 'Logo') ||
        fileError(photoFile, 'Business photo');

      if (validation) {
        note.textContent = validation;
        note.style.color = '#B42318';
        return;
      }

      if (!byId('add-permission')?.checked) {
        note.textContent =
          'Please confirm you have permission to submit these details and images.';

        note.style.color = '#B42318';
        return;
      }

      const id = crypto.randomUUID();

      const logoPath = logoFile
        ? `${id}/logo.${extension(logoFile)}`
        : logoUrl;

      const photoPath = photoFile
        ? `${id}/photo.${extension(photoFile)}`
        : photoUrl;

      const record = {
        id,
        business_name: value('add-business'),
        country: value('add-country'),
        region: value('add-state') || null,
        service_area: value('add-service-area') || null,
        category: value('add-category'),
        website: value('add-website') || null,
        phone: value('add-phone') || null,
        hours: value('add-hours') || null,
        business_email: value('add-email'),
        contact_name: value('add-owner') || null,
        description: value('add-description'),
        logo_path: logoPath,
        photo_path: photoPath,
        status: 'pending'
      };

      button.disabled = true;

      const originalLabel = button.textContent;
      button.textContent = 'Submitting…';

      note.style.color = '#39445F';
      note.textContent =
        'Saving your application and uploading the two images. Please keep this page open.';

      try {
        const { error: insertError } = await client
          .from('business_submissions')
          .insert(record);

        if (insertError) throw insertError;

        if (logoFile) {
          const { error } = await client.storage
            .from(BUCKET)
            .upload(logoPath, logoFile, {
              upsert: false,
              contentType: logoFile.type
            });

          if (error) {
            throw new Error(
              'Your application was saved, but the logo upload failed: ' +
              error.message +
              '. Please contact the directory administrator with your business name.'
            );
          }
        }

        if (photoFile) {
          const { error } = await client.storage
            .from(BUCKET)
            .upload(photoPath, photoFile, {
              upsert: false,
              contentType: photoFile.type
            });

          if (error) {
            throw new Error(
              'Your application was saved, but the business photo upload failed: ' +
              error.message +
              '. Please contact the directory administrator with your business name.'
            );
          }
        }

        // Send customer confirmation after application and image uploads succeed.
        let emailNotice = '';

        const { error: emailError } = await client.functions.invoke('smart-worker', {
          body: {
            event: 'submission_received',
            submission_id: id
          }
        });

        if (emailError) {
          console.error('Zunovex confirmation email failed:', emailError);

          emailNotice =
            ' Your application is saved, but we could not send the confirmation email. Please contact the directory administrator if needed.';
        }

        note.style.color = '#067647';

        note.textContent =
          'Application submitted successfully. It is Pending review and will not appear publicly until approved.' +
          emailNotice;

        form.reset();

        if (byId('add-logo-file-name')) {
          byId('add-logo-file-name').textContent =
            'No logo file selected.';
        }

        if (byId('add-photo-file-names')) {
          byId('add-photo-file-names').textContent =
            'No photo file selected.';
        }

      } catch (error) {
        console.error('Zunovex submission failed:', error);

        note.style.color = '#B42318';
        note.textContent =
          error.message ||
          'We could not submit this application. Please try again.';

      } finally {
        button.disabled = false;
        button.textContent = originalLabel;
      }
    });
  }

  wireFilters();
  setupSubmission();
  loadApproved();

  window.ZUNOVEX_DIRECTORY_CLIENT = client;
})();

