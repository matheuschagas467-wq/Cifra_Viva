// session-store.js
// Guarda sessões de cifra no localStorage do navegador (nada sai do dispositivo). Permite
// salvar a cifra atual com um nome, listar sessões anteriores, recarregá-las na tela e
// apagá-las.

class SessionStore {
  static KEY = 'cifra-viva:sessions';
  static MAX_SESSIONS = 20;

  static list() {
    try {
      const raw = localStorage.getItem(this.KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (err) {
      console.warn('Não foi possível ler as sessões salvas:', err);
      return [];
    }
  }

  static save(name, entries) {
    const sessions = this.list();
    const session = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      name: name && name.trim() ? name.trim() : 'Sessão sem nome',
      date: new Date().toISOString(),
      entries,
    };
    sessions.unshift(session);
    if (sessions.length > this.MAX_SESSIONS) sessions.length = this.MAX_SESSIONS;

    try {
      localStorage.setItem(this.KEY, JSON.stringify(sessions));
    } catch (err) {
      console.warn('Não foi possível salvar a sessão:', err);
      return null;
    }
    return session;
  }

  static remove(id) {
    const sessions = this.list().filter((s) => s.id !== id);
    try {
      localStorage.setItem(this.KEY, JSON.stringify(sessions));
    } catch (err) {
      console.warn('Não foi possível remover a sessão:', err);
    }
    return sessions;
  }

  static get(id) {
    return this.list().find((s) => s.id === id) || null;
  }
}
