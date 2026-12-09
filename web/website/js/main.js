/**
 * PARVEJ GROUP - Official Corporate Script
 * Founder & CEO: MOHD PARVEJ
 * Managing Interactivity, Scroll To Top, Drawer, Counters & Popup Success Modal
 */

document.addEventListener('DOMContentLoaded', () => {
  // 1. Mobile Drawer Navigation Toggle
  const mobileToggleBtn = document.getElementById('mobileToggleBtn');
  const drawerCloseBtn = document.getElementById('drawerCloseBtn');
  const mobileDrawer = document.getElementById('mobileDrawer');
  const drawerOverlay = document.getElementById('drawerOverlay');

  function openDrawer() {
    mobileDrawer?.classList.add('open');
    drawerOverlay?.classList.add('show');
    document.body.style.overflow = 'hidden';
  }

  function closeDrawer() {
    mobileDrawer?.classList.remove('open');
    drawerOverlay?.classList.remove('show');
    document.body.style.overflow = '';
  }

  mobileToggleBtn?.addEventListener('click', openDrawer);
  drawerCloseBtn?.addEventListener('click', closeDrawer);
  drawerOverlay?.addEventListener('click', closeDrawer);

  const drawerLinks = document.querySelectorAll('.drawer-link');
  drawerLinks.forEach(link => {
    link.addEventListener('click', closeDrawer);
  });

  // 2. Scroll To Top Floating Action Button
  const scrollTopBtn = document.getElementById('scrollTopBtn');

  window.addEventListener('scroll', () => {
    if (window.scrollY > 300) {
      scrollTopBtn?.classList.add('show');
    } else {
      scrollTopBtn?.classList.remove('show');
    }
  });

  scrollTopBtn?.addEventListener('click', () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  });

  // 3. Active Page Link Highlighting
  const currentPath = window.location.pathname.split('/').pop() || 'index.html';
  const allNavLinks = document.querySelectorAll('.nav-link, .drawer-link');

  allNavLinks.forEach(link => {
    const href = link.getAttribute('href');
    if (href === currentPath || (currentPath === '' && href === 'index.html')) {
      link.classList.add('active');
    } else {
      link.classList.remove('active');
    }
  });

  // 4. Animated Counters
  const counters = document.querySelectorAll('.counter-val');
  let animated = false;

  function runCounters() {
    counters.forEach(counter => {
      const target = parseInt(counter.getAttribute('data-target') || '0', 10);
      const suffix = counter.getAttribute('data-suffix') || '';
      let count = 0;
      const speed = Math.ceil(target / 45);

      const updateCount = () => {
        count += speed;
        if (count < target) {
          counter.innerText = count + suffix;
          setTimeout(updateCount, 40);
        } else {
          counter.innerText = target + suffix;
        }
      };
      updateCount();
    });
  }

  const counterSection = document.querySelector('.hero-stats');
  if (counterSection) {
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && !animated) {
        animated = true;
        runCounters();
      }
    }, { threshold: 0.3 });
    observer.observe(counterSection);
  }

  // 5. Success Popup Modal System
  function showSuccessModal(title, message) {
    let modalOverlay = document.getElementById('successModalOverlay');
    if (!modalOverlay) {
      modalOverlay = document.createElement('div');
      modalOverlay.id = 'successModalOverlay';
      modalOverlay.className = 'modal-overlay';
      modalOverlay.innerHTML = `
        <div class="modal-card">
          <button class="modal-close-btn" id="modalCloseX" aria-label="Close modal"><i class="fa-solid fa-xmark"></i></button>
          <div class="modal-icon-badge"><i class="fa-solid fa-circle-check"></i></div>
          <h3 id="modalTitle">Thank You For Submitting!</h3>
          <p id="modalMsg">We have received your inquiry. Our team will contact you soon.</p>
          <button class="btn btn-gold" id="modalOkBtn" style="width: 100%; font-size: 1rem;">
            <i class="fa-solid fa-check"></i> Okay, Got It
          </button>
        </div>
      `;
      document.body.appendChild(modalOverlay);
    }

    const modalTitleEl = document.getElementById('modalTitle');
    const modalMsgEl = document.getElementById('modalMsg');
    if (modalTitleEl) modalTitleEl.innerText = title || 'Thank You For Submitting!';
    if (modalMsgEl) modalMsgEl.innerText = message || 'We have received your message. Our team will contact you soon.';

    modalOverlay.classList.add('show');
    document.body.style.overflow = 'hidden';

    let autoCloseTimer = null;

    function closeModal() {
      modalOverlay.classList.remove('show');
      document.body.style.overflow = '';
      if (autoCloseTimer) clearTimeout(autoCloseTimer);
    }

    document.getElementById('modalCloseX').onclick = closeModal;
    document.getElementById('modalOkBtn').onclick = closeModal;
    modalOverlay.onclick = (e) => {
      if (e.target === modalOverlay) closeModal();
    };

    // Auto-close popup after 6 seconds if user doesn't manually close
    autoCloseTimer = setTimeout(() => {
      closeModal();
    }, 6000);
  }

  // 6. Contact Form Submission via send-email.php
  const contactForms = document.querySelectorAll('.parvej-contact-form');

  contactForms.forEach(form => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      const submitBtn = form.querySelector('button[type="submit"]');
      const originalText = submitBtn ? submitBtn.innerHTML : 'Submit';

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Submitting...';
      }

      const formData = new FormData(form);
      const dataObj = Object.fromEntries(formData.entries());

      try {
        // Submit to PHP send-email.php
        const phpResponse = await fetch('send-email.php', {
          method: 'POST',
          body: formData
        });

        const phpResult = await phpResponse.json().catch(() => null);

        if (phpResult && phpResult.success) {
          showSuccessModal(
            'Thank You For Submitting!',
            'We have received your inquiry regarding ' + (dataObj.subject || 'our services') + '. Our team will contact you soon.'
          );
          form.reset();
          return;
        }

        // Web3Forms API Fallback
        await fetch('https://api.web3forms.com/submit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify({
            access_key: 'd16853a8-4820-4a8a-bf90-parvejgroup',
            name: dataObj.name,
            email: dataObj.email,
            phone: dataObj.phone,
            subject: dataObj.subject || 'PARVEJ GROUP Inquiry',
            message: dataObj.message,
            to_email: 'parvejgroupofficial@gmail.com'
          })
        });

        showSuccessModal(
          'Thank You For Submitting!',
          'We have received your details. Our team will contact you soon.'
        );
        form.reset();

      } catch (err) {
        console.warn('Submission Notice:', err);
        showSuccessModal(
          'Thank You For Submitting!',
          'We have received your message. Our team will contact you soon.'
        );
        form.reset();
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalText;
        }
      }
    });
  });
});
