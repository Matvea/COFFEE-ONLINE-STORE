import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Title } from '../components/Layout'
import Icon from '../components/Icon'
import ProductCard from '../components/ProductCard'
import { groups, useCatalog } from '../hooks/useCatalog'
import { useShop } from '../hooks/useShop'
import s from './Catalog.module.css'

const sorts = {
  popular: 'По популярности',
  price_asc: 'Сначала дешевле',
  price_desc: 'Сначала дороже',
  rating: 'По рейтингу',
  newest: 'Сначала новые',
  name: 'По названию',
}

function Filters({ params, change, filters }) {
  const [open, setOpen] = useState(null)
  const values = (field) => params.get(field)?.split(',') ?? []
  const fields = Object.keys(groups)
  const count = fields.reduce((n, field) => n + values(field).length, 0)
  function toggle(field, value) {
    const list = values(field)
    change({
      [field]: (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]).join(','),
    })
  }
  return (
    <aside className={s.filters}>
      <button
        className={s.toggle}
        aria-controls="filters"
        onClick={() => setOpen(open == null ? window.matchMedia('(max-width: 900px)').matches : !open)}
      >
        Фильтры <Icon name="filters" />
        <span>{count}</span>
      </button>
      <div id="filters" className={s.groups} data-open={open}>
        {fields.map((field) => (
          <details key={field} open>
            <summary>
              {groups[field]}
              <Icon name="up" size={20} />
            </summary>
            {filters[field].map(({ value, label }) => (
              <label key={value}>
                <input
                  type="checkbox"
                  checked={values(field).includes(String(value))}
                  onChange={() => toggle(field, String(value))}
                />
                {label}
              </label>
            ))}
          </details>
        ))}
        <button
          className="primary"
          onClick={() => change(Object.fromEntries(fields.map((f) => [f, ''])))}
        >
          Сбросить фильтры
        </button>
      </div>
    </aside>
  )
}

function Paginator({ page, pages, go, loading }) {
  if (pages <= 1) return null
  const numbers = []
  for (let n = 1; n <= pages; n++) {
    if (n === 1 || n === pages || Math.abs(n - page) <= 1 || (page === 1 && n === 3)) numbers.push(n)
    else if (numbers.at(-1) !== '…') numbers.push('…')
  }
  return (
    <nav className={s.pagination} aria-label="Страницы">
      <button
        aria-label="Предыдущая страница"
        disabled={page === 1 || loading}
        onClick={() => go(page - 1)}
      >
        <Icon name="prev" />
      </button>
      {numbers.map((n, i) =>
        n === '…' ? (
          <span key={'gap' + i}>…</span>
        ) : (
          <button
            key={n}
            aria-current={page === n ? 'page' : undefined}
            disabled={loading}
            onClick={() => go(n)}
          >
            {n}
          </button>
        ),
      )}
      <button
        aria-label="Следующая страница"
        disabled={page >= pages || loading}
        onClick={() => go(page + 1)}
      >
        <Icon name="next" />
      </button>
      {page < pages && (
        <button className={s.more} disabled={loading} onClick={() => go(page + 1, true)}>
          Показать ещё
        </button>
      )}
    </nav>
  )
}

export default function Catalog() {
  const { filters } = useShop()
  const [params, setParams] = useSearchParams()
  const { data, meta, page, from, loading, error, reload } = useCatalog(params)
  function change(values) {
    const updated = new URLSearchParams(params)
    updated.delete('page')
    updated.delete('from')
    for (const [k, v] of Object.entries(values)) {
      if (v) updated.set(k, v)
      else updated.delete(k)
    }
    setParams(updated)
  }
  function go(n, append = false) {
    change({ page: n, from: append ? from : null })
    if (!append) window.scrollTo(0, 0)
  }
  return (
    <>
      <Title total={meta?.total}>Каталог кофе</Title>
      <main className={'wrap ' + s.catalog}>
        <Filters filters={filters} params={params} change={change} />
        <section className="stack" aria-label="Каталог" aria-busy={loading}>
          <div className={s.tools}>
            <div className={s.tabs}>
              {filters.tab.map((t) => (
                <button
                  key={t.value}
                  aria-pressed={(params.get('tab') || 'all') === t.value}
                  onClick={() => change({ tab: t.value })}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <label className={s.sort}>
              {sorts[params.get('sort')] || 'Сортировка'} <Icon name="sort" />
              <select
                aria-label="Сортировка"
                value={params.get('sort') || ''}
                onChange={(e) => change({ sort: e.target.value })}
              >
                <option value="">Сортировка</option>
                {Object.entries(sorts).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {error && (
            <div role="alert" className="notice">
              Не удалось загрузить каталог.
              <button onClick={reload}>Повторить</button>
              <button onClick={() => setParams({})}>Сбросить параметры</button>
            </div>
          )}
          {data && !data.length && (
            <div role="status" className="notice">
              Товары не найдены.
              <button onClick={() => setParams({})}>Показать все</button>
            </div>
          )}
          {data?.length > 0 && (
            <div className={s.grid}>
              {data.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
          {loading && <p role="status">Загрузка…</p>}
          {meta && <Paginator page={page} pages={meta.pages} go={go} loading={loading} />}
        </section>
      </main>
    </>
  )
}
