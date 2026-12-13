export function initLayoutControls(map, onLayoutResize) {
  const resizer = document.getElementById('resizer');
  const sidebar = document.getElementById('sidebar');
  const fullscreenBtn = document.getElementById('fullscreenBtn');

  let isResizing = false;

  function applyResize(clientX, clientY) {
    if (window.innerWidth > 768) {
      sidebar.style.width = `${clientX}px`;
    } else {
      sidebar.style.height = `${clientY}px`;
    }
    if (map) map.invalidateSize();
    if (onLayoutResize) onLayoutResize();
  }

  resizer.addEventListener('mousedown', () => {
    isResizing = true;
  });

  resizer.addEventListener('touchstart', e => {
    isResizing = true;
    e.preventDefault();
  }, { passive: false });

  window.addEventListener('mousemove', e => {
    if (isResizing) applyResize(e.clientX, e.clientY);
  });

  window.addEventListener('touchmove', e => {
    if (isResizing && e.touches.length > 0) {
      applyResize(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive: false });

  window.addEventListener('mouseup', () => {
    isResizing = false;
  });

  window.addEventListener('touchend', () => {
    isResizing = false;
  });

  window.addEventListener('resize', () => {
    if (map) map.invalidateSize();
    if (onLayoutResize) onLayoutResize();
  });

  fullscreenBtn.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  });

  document.addEventListener('fullscreenchange', () => {
    fullscreenBtn.textContent = document.fullscreenElement ? 'Zmenšit' : 'Na celou obrazovku';
    setTimeout(() => {
      if (map) map.invalidateSize();
      if (onLayoutResize) onLayoutResize();
    }, 50);
  });

  const toggleSidebarBtn = document.getElementById('toggleSidebarBtn');
  if (toggleSidebarBtn) {
    toggleSidebarBtn.addEventListener('click', () => {
      const hidden = document.body.classList.toggle('sidebar-hidden');
      toggleSidebarBtn.textContent = hidden ? 'Zobrazit panel' : 'Skrýt panel';
      setTimeout(() => {
        if (map) map.invalidateSize();
        if (onLayoutResize) onLayoutResize();
      }, 50);
    });
  }
}
