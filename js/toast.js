// toast.js
// Sistema simples de notificações temporárias (toasts). Usado para feedback pontual
// ("cifra copiada", "sessão salva", erros) sem depender de nenhuma biblioteca.

class ToastManager {
  constructor(containerEl) {
    this.container = containerEl;
  }

  show(message, { type = 'info', duration = 3200 } = {}) {
    const toastEl = document.createElement('div');
    toastEl.className = `toast toast-${type}`;
    toastEl.setAttribute('role', 'status');

    const iconName = type === 'success' ? 'check' : type === 'error' ? 'alert' : 'clock';
    toastEl.innerHTML = `<span class="toast-icon">${icon(iconName)}</span><span class="toast-message"></span>`;
    toastEl.querySelector('.toast-message').textContent = message;

    this.container.appendChild(toastEl);

    requestAnimationFrame(() => toastEl.classList.add('is-visible'));

    const remove = () => {
      toastEl.classList.remove('is-visible');
      setTimeout(() => toastEl.remove(), 220);
    };

    setTimeout(remove, duration);
    toastEl.addEventListener('click', remove);
  }

  success(message) {
    this.show(message, { type: 'success' });
  }

  error(message) {
    this.show(message, { type: 'error', duration: 4200 });
  }
}
