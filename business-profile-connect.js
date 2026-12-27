/* Zunovex Individual Business Profile */
(function () {
  'use strict';

  const BUCKET = 'business-images';

  const $ = id => document.getElementById(id);

  const statusBox = $('profile-status');
  const profileCard = $('business-profile');

  if (!statusBox || !profileCard) {
    console.error('Business profile HTML elements are missing.');
    return;
  }

  if (
    !window.supabase ||
    !window.ZUNOVEX_SUPABASE_URL ||
    !window.ZUNOVEX_SUPABASE_PUBLISHABLE_KEY
  ) {
    statusBox.textContent =
      'The business profile could not connect. Supabase configuration is missing.';
    return;
  }

  const client = window.supabase.createClient(
    window.ZUNOVEX_SUPABASE_URL,
    window.ZUNOVEX_SUPABASE_PUBLISHABLE_KEY
  );

  function setText(id, value) {
    const element = $(id);

    if (element) {
      element.textContent = value || '';
    }
  }

  function showDetail(wrapperId, valueId, value) {
    const wrapper = $(wrapperId);
    const element = $(valueId);

    if (!wrapper || !element || !value) return;

    element.textContent = value;
    wrapper.hidden = false;
  }

  function validHttpsUrl(value) {
    if (!value || typeof value !== 'string') return '';

    try {
      const url = new URL(value);

      if (url.protocol !== 'https:') return '';

      return url.href;
    } catch (_) {
      return '';
    }
  }

  function isPremiumActive(business) {
    if (!business || !business.premium_profile_expires_at) {
      return false;
    }

    const expiry = new Date(
      business.premium_profile_expires_at
    ).getTime();

    return Number.isFinite(expiry) && expiry > Date.now();
  }

  async function getImageUrl(path) {
    if (!path || typeof path !== 'string') return '';

    const externalUrl = validHttpsUrl(path);

    if (externalUrl) return externalUrl;

    const { data, error } = await client.storage
      .from(BUCKET)
      .createSignedUrl(path, 3600);

    if (error) {
      console.error('Business image loading failed:', error);
      return '';
    }

    return data?.signedUrl || '';
  }

  function setImage(id, url, alt) {
    const image = $(id);

    if (!image || !url) return;

    image.src = url;
    image.alt = alt || 'Business image';
    image.hidden = false;

    image.onerror = function () {
      image.hidden = true;
    };
  }

  function setLink(id, url) {
    const link = $(id);

    if (!link || !url) return;

    link.href = url;
    link.hidden = false;
  }

  function showPremiumSection(id, hasContent) {
    const section = $(id);

    if (section) {
      section.hidden = !hasContent;
    }
  }

  function parseArray(value) {
    if (Array.isArray(value)) {
      return value;
    }

    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);

        return Array.isArray(parsed) ? parsed : [];
      } catch (_) {
        return [];
      }
    }

    return [];
  }

  // Record an analytics event in Supabase.
  async function recordAnalyticsEvent(businessId, eventType) {
    try {
      const { error } = await client
        .from('business_analytics_events')
        .insert({
          business_id: businessId,
          event_type: eventType
        });

      if (error) {
        console.error('Business analytics recording failed:', error);
      }

      return !error;
    } catch (error) {
      console.error('Business analytics error:', error);
      return false;
    }
  }

  // Count only one profile view per business per browsing session.
  async function recordProfileView(businessId) {
    const storageKey = 'zunovex_profile_view_' + businessId;

    try {
      if (sessionStorage.getItem(storageKey)) {
        return;
      }

      const recorded = await recordAnalyticsEvent(
        businessId,
        'profile_view'
      );

      if (recorded) {
        sessionStorage.setItem(storageKey, '1');
      }
    } catch (error) {
      console.error('Profile view tracking error:', error);
    }
  }

  // Track clicks on the business contact links.
  function setupClickTracking(businessId) {
    const trackingLinks = [
      ['website-link', 'website_click'],
      ['phone-link', 'phone_click'],
      ['email-link', 'email_click']
    ];

    trackingLinks.forEach(([elementId, eventType]) => {
      const link = $(elementId);

      if (!link) return;

      link.addEventListener('click', function () {
        recordAnalyticsEvent(businessId, eventType);
      });
    });
  }

  // Display Premium Profile introduction.
  function renderPremiumIntro(business) {
    const intro = business.profile_intro;

    if (!intro || typeof intro !== 'string' || !intro.trim()) {
      return;
    }

    setText('business-premium-intro', intro.trim());

    showPremiumSection(
      'premium-intro-section',
      true
    );
  }

  // Display Premium Profile services.
  function renderPremiumServices(business) {
    const services = parseArray(business.profile_services);

    const list = $('business-services');

    if (!list) return;

    list.replaceChildren();

    services.forEach(service => {
      let serviceText = '';

      if (typeof service === 'string') {
        serviceText = service.trim();
      } else if (service && typeof service.name === 'string') {
        serviceText = service.name.trim();
      }

      if (!serviceText) return;

      const item = document.createElement('li');

      item.textContent = serviceText;

      list.appendChild(item);
    });

    showPremiumSection(
      'premium-services-section',
      list.children.length > 0
    );
  }

  // Display Premium Profile gallery images.
  async function renderPremiumGallery(business) {
    const paths = parseArray(
      business.additional_image_paths
    );

    const gallery = $('business-gallery');

    if (!gallery) return;

    gallery.replaceChildren();

    const validPaths = paths.filter(path => {
      return typeof path === 'string' && path.trim();
    });

    if (!validPaths.length) {
      showPremiumSection(
        'premium-gallery-section',
        false
      );

      return;
    }

    const imageUrls = await Promise.all(
      validPaths.map(path => getImageUrl(path))
    );

    imageUrls.forEach((url, index) => {
      if (!url) return;

      const image = document.createElement('img');

      image.src = url;
      image.alt =
        (business.business_name || 'Business') +
        ' gallery image ' +
        (index + 1);

      image.loading = 'lazy';

      image.onerror = function () {
        image.remove();
      };

      gallery.appendChild(image);
    });

    showPremiumSection(
      'premium-gallery-section',
      gallery.children.length > 0
    );
  }

  // Display Premium Profile website links.
  function renderPremiumLinks(business) {
    const links = parseArray(business.website_links);

    const container = $('business-website-links');

    if (!container) return;

    container.replaceChildren();

    links.forEach(item => {
      if (!item || typeof item !== 'object') return;

      const url = validHttpsUrl(item.url);

      if (!url) return;

      const link = document.createElement('a');

      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent =
        typeof item.label === 'string' && item.label.trim()
          ? item.label.trim()
          : 'Visit link';

      container.appendChild(link);
    });

    showPremiumSection(
      'premium-links-section',
      container.children.length > 0
    );
  }

  // Display Premium Profile portfolio items.
  function renderPremiumPortfolio(business) {
    const items = parseArray(business.portfolio_items);

    const container = $('business-portfolio');

    if (!container) return;

    container.replaceChildren();

    items.forEach(item => {
      if (!item || typeof item !== 'object') return;

      const card = document.createElement('div');

      card.className = 'portfolio-item';

      if (typeof item.title === 'string' && item.title.trim()) {
        const heading = document.createElement('h3');

        heading.textContent = item.title.trim();

        card.appendChild(heading);
      }

      if (
        typeof item.description === 'string' &&
        item.description.trim()
      ) {
        const description = document.createElement('p');

        description.textContent = item.description.trim();

        card.appendChild(description);
      }

      const url = validHttpsUrl(item.url);

      if (url) {
        const link = document.createElement('a');

        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'View project ↗';

        card.appendChild(link);
      }

      if (card.children.length) {
        container.appendChild(card);
      }
    });

    showPremiumSection(
      'premium-portfolio-section',
      container.children.length > 0
    );
  }

  // Display the same active membership and placement badges as the directory card.
  // Legacy featured/sponsored flags without expiry remain active for compatibility.
  function isBenefitActive(flag, expiryValue) {
    if (flag !== true) return false;
    if (!expiryValue) return true;

    const expiry = new Date(expiryValue).getTime();

    return Number.isFinite(expiry) && expiry > Date.now();
  }

  function renderBusinessBadges(business) {
    const businessPlusBadge = $('business-plus-badge');
    const featuredBadge = $('featured-badge');
    const sponsoredBadge = $('sponsored-badge');

    if (businessPlusBadge) {
      businessPlusBadge.hidden = !isPremiumActive({
        premium_profile_expires_at: business.business_plus_expires_at
      });
    }

    if (featuredBadge) {
      featuredBadge.hidden = !isBenefitActive(
        business.is_featured,
        business.featured_expires_at
      );
    }

    if (sponsoredBadge) {
      sponsoredBadge.hidden = !isBenefitActive(
        business.is_sponsored,
        business.sponsored_expires_at
      );
    }
  }

  // Only render Premium Profile content while the plan is active.
  async function renderPremiumProfile(business) {
    const active = isPremiumActive(business);

    const badge = $('premium-badge');

    if (badge) {
      badge.hidden = !active;
    }

    const premiumSections = [
      'premium-intro-section',
      'premium-services-section',
      'premium-gallery-section',
      'premium-links-section',
      'premium-portfolio-section'
    ];

    if (!active) {
      premiumSections.forEach(id => {
        const section = $(id);

        if (section) {
          section.hidden = true;
        }
      });

      return;
    }

    renderPremiumIntro(business);
    renderPremiumServices(business);
    renderPremiumLinks(business);
    renderPremiumPortfolio(business);

    await renderPremiumGallery(business);
  }

  async function loadBusinessProfile() {
    const params = new URLSearchParams(
      window.location.search
    );

    const businessId = params.get('id');

    if (!businessId) {
      statusBox.textContent =
        'No business was selected. Please return to the Business Directory and select a business.';

      return;
    }

    statusBox.textContent = 'Loading business profile…';

    try {
      const { data: business, error } = await client
        .from('approved_businesses')
        .select('*')
        .eq('id', businessId)
        .maybeSingle();

      if (error) throw error;

      if (!business) {
        statusBox.textContent =
          'This business profile could not be found. It may no longer be available in the approved directory.';

        return;
      }

      setText('business-name', business.business_name);
      setText('business-category', business.category);

      const location = [
        business.country,
        business.region,
        business.service_area
      ].filter(Boolean).join(' · ');

      setText('business-location', location);

      setText(
        'business-description',
        business.description
      );

      showDetail(
        'hours-wrap',
        'business-hours',
        business.hours
      );

      showDetail(
        'service-area-wrap',
        'business-service-area',
        business.service_area
      );

      showDetail(
        'phone-wrap',
        'business-phone',
        business.phone
      );

      showDetail(
        'email-wrap',
        'business-email',
        business.business_email
      );

      const [logoUrl, photoUrl] = await Promise.all([
        getImageUrl(business.logo_path),
        getImageUrl(business.photo_path)
      ]);

      setImage(
        'business-logo',
        logoUrl,
        (business.business_name || 'Business') + ' logo'
      );

      setImage(
        'business-photo',
        photoUrl,
        (business.business_name || 'Business') + ' photo'
      );

      // Match the active membership and placement badges shown on directory cards.
      renderBusinessBadges(business);

      // Render Premium Profile content only if the plan is active.
      await renderPremiumProfile(business);

      const website = validHttpsUrl(business.website);
      const email = business.business_email || '';
      const phone = business.phone || '';

      setLink('website-link', website);

      if (email) {
        setLink(
          'email-link',
          'mailto:' + email
        );
      }

      if (phone) {
        setLink(
          'phone-link',
          'tel:' + phone.replace(/[^\d+]/g, '')
        );
      }

      const actions = $('profile-actions');

      if (actions) {
        const hasAction = Boolean(
          website || email || phone
        );

        actions.hidden = !hasAction;
      }

      // Start analytics tracking after the approved profile loads.
      setupClickTracking(business.id);

      recordProfileView(business.id);

      statusBox.hidden = true;
      profileCard.hidden = false;

    } catch (error) {
      console.error(
        'Zunovex business profile error:',
        error
      );

      statusBox.textContent =
        'We could not load this business profile. Please refresh the page and try again.';
    }
  }

  const year = $('year');

  if (year) {
    year.textContent = new Date().getFullYear();
  }

  loadBusinessProfile();

})();
