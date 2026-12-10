export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatTimeRemaining(ms) {
  const clamped = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function formatTimestamp(ts) {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '—';
  }
}

export function renderStatusPill(tone, label) {
  return `<span class="status-pill status-pill--${escapeHtml(tone)}">${escapeHtml(label)}</span>`;
}

export function renderCallout(tone, title, bodyHtml) {
  return `
    <div class="callout callout--${escapeHtml(tone)}" role="status">
      <p class="callout__title">${escapeHtml(title)}</p>
      <div>${bodyHtml}</div>
    </div>
  `;
}

export function createFocusTrapController(backdropEl, dialogEl, onEscape) {
  let previousFocus = null;
  let active = false;

  function getFocusable() {
    return Array.from(
      dialogEl.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    );
  }

  function handleKeydown(event) {
    if (!active) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (onEscape) onEscape();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = getFocusable();
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return {
    open() {
      if (!active) {
        previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        document.addEventListener('keydown', handleKeydown);
        active = true;
      }
      backdropEl.hidden = false;
      requestAnimationFrame(() => {
        const focusable = getFocusable();
        if (focusable[0]) focusable[0].focus();
      });
    },
    isOpen() {
      return active;
    },
    close() {
      if (!active) return;
      active = false;
      backdropEl.hidden = true;
      document.removeEventListener('keydown', handleKeydown);
      if (previousFocus && typeof previousFocus.focus === 'function') {
        previousFocus.focus();
      }
      previousFocus = null;
    }
  };
}
