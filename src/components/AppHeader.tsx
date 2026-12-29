import { Activity, History } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'

export function AppHeader() {
  return (
    <header className="app-header">
      <div className="header-inner">
        <Link className="brand" to="/" aria-label="动见首页">
          <span className="brand-mark" aria-hidden="true">
            <Activity size={22} strokeWidth={2.4} />
          </span>
          <span>动见</span>
        </Link>
        <nav className="main-nav" aria-label="主导航">
          <NavLink to="/" end>训练</NavLink>
          <NavLink to="/results">
            <History size={17} aria-hidden="true" />
            最近结果
          </NavLink>
        </nav>
      </div>
    </header>
  )
}
