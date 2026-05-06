// Hash-based 路由管理
export class Router {
  constructor() {
    this.routes = new Map();
    this.currentPage = null;
  }

  register(path, pageComponent) {
    this.routes.set(path, pageComponent);
  }

  async init() {
    await this.registerRoutes();
  }

  async registerRoutes() {
    const { HomePage } = await import('./pages/home.js');
    const { RetrospectivePage } = await import('./pages/retrospective.js');
    const { HistoryPage } = await import('./pages/history.js');
    const { SettingsPage } = await import('./pages/settings.js');
    const { HostPage } = await import('./pages/host.js');
    const { JoinPage } = await import('./pages/join.js');
    const { LoginPage } = await import('./pages/login.js');
    const { RegisterPage } = await import('./pages/register.js');

    this.register('/retrospective/:meetingId', RetrospectivePage);
    this.register('/join/:meetingId', JoinPage);
    this.register('/', HomePage);
    this.register('/retro', RetrospectivePage);
    this.register('/history', HistoryPage);
    this.register('/settings', SettingsPage);
    this.register('/host', HostPage);
    this.register('/join', JoinPage);
    this.register('/login', LoginPage);
    this.register('/register', RegisterPage);
  }

  async handleRoute() {
    const hash = window.location.hash.slice(1) || '/';
    const [path, query = ''] = hash.split('?');

    let matchedRoute = null;
    let params = {};

    for (const [route] of this.routes.entries()) {
      if (this.matchRoute(route, path)) {
        matchedRoute = route;
        params = this.extractParams(route, path);
        break;
      }
    }

    if (!matchedRoute) matchedRoute = '/';

    const PageComponent = this.routes.get(matchedRoute);
    if (!PageComponent) return;

    if (this.currentPage?.destroy) this.currentPage.destroy();

    const app = document.getElementById('app');
    app.innerHTML = '';

    this.currentPage = new PageComponent(params, query);
    await this.currentPage.render(app);
  }

  matchRoute(route, path) {
    if (route === path) return true;
    const rp = route.split('/');
    const pp = path.split('/');
    if (rp.length !== pp.length) return false;
    for (let i = 0; i < rp.length; i++) {
      if (!rp[i].startsWith(':') && rp[i] !== pp[i]) return false;
    }
    return true;
  }

  extractParams(route, path) {
    const params = {};
    const rp = route.split('/');
    const pp = path.split('/');
    for (let i = 0; i < rp.length; i++) {
      if (rp[i].startsWith(':')) params[rp[i].slice(1)] = pp[i];
    }
    return params;
  }

  navigate(path) {
    window.location.hash = path;
  }
}
