import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import Icon from './Icon'
import { countText } from '../utils/format'
import s from './Layout.module.css'

function Search() {
  const { pathname, search } = useLocation()
  const query = new URLSearchParams(search).get('q') || ''
  const [value, setValue] = useState(query)
  const [lastQuery, setLastQuery] = useState(query)
  if (lastQuery !== query) {
    setLastQuery(query)
    if (value.trim() !== query) setValue(query)
  }
  const timer = useRef()
  const navigate = useNavigate()
  useEffect(() => () => clearTimeout(timer.current), [search, pathname])

  function submit(text) {
    clearTimeout(timer.current)
    const params = new URLSearchParams(pathname === '/' ? search : '')
    params.delete('page')
    params.delete('from')
    if (text.trim()) params.set('q', text.trim())
    else params.delete('q')
    navigate({ pathname: '/', search: params.toString() }, { replace: pathname === '/' })
  }
  return (
    <form
      className={s.search}
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        submit(value)
      }}
    >
      <input
        type="search"
        placeholder="Поиск"
        aria-label="Поиск"
        value={value}
        onChange={(e) => {
          const text = e.target.value
          setValue(text)
          clearTimeout(timer.current)
          timer.current = setTimeout(() => submit(text), 400)
        }}
      />
      <button aria-label="Найти">
        <Icon name="search" size={20} />
      </button>
    </form>
  )
}

export function Header({ count }) {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return (
    <header className={s.header}>
      <div className={s.bar}>
        <nav className="wrap">
          <Link to="/" className={s.logo} aria-label="Tatte coffee — каталог">
            <Icon name="logo" size={74} alt="Tatte" />
            отличие в качестве
          </Link>
          <Search />
          <Link to="/cart" className={s.cart} aria-label={'Корзина, ' + countText(count)}>
            <Icon name="cart" size={20} />
            <span className={s.counter}>{count}</span>
          </Link>
        </nav>
      </div>
    </header>
  )
}

export function Title({ children, total }) {
  return (
    <div className={s.title}>
      <div className="wrap">
        <h1>{children}</h1>
        {total != null && <span aria-live="polite">{countText(total)}</span>}
      </div>
    </div>
  )
}

export function Footer() {
  return (
    <footer className={s.footer}>
      <div className="wrap">
        <p>
          © 2026 Использование любых материалов с данного ресурса возможно только после письменного
          согласия владельца авторских прав
        </p>
        <div>
          WHITE<span>LABEL</span>IT
        </div>
      </div>
    </footer>
  )
}
