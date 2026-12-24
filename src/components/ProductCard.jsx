import { useState } from 'react'
import { photo } from '../api/catalog'
import { useShop } from '../hooks/useShop'
import { available, key, variant } from '../store/cart'
import { label, rub } from '../utils/format'
import { Mark, Options, Quantity } from './Options'
import Icon from './Icon'
import s from './ProductCard.module.css'

const badges = [
  ['is_new', 'Новинка'],
  ['is_sale', 'Акция'],
  ['is_bestseller', 'Популярное'],
  ['is_weekly', 'Сорт недели'],
  ['is_recommended', 'Рекомендуем'],
]

function Meter({ title, score }) {
  return (
    <div aria-label={title + ' ' + score + ' из 10'} role="img">
      {title}
      <div>
        {Array.from({ length: 10 }, (_, i) => (
          <Icon key={i} name={i < score ? 'dot' : 'pale'} size={6} />
        ))}
      </div>
    </div>
  )
}

function defaults(product, cart, warehouses) {
  const saved = cart.find(
    (item) =>
      item.id === product.id &&
      variant({ ...item, product }) &&
      warehouses.some((w) => w.value === item.warehouse),
  )
  if (saved) return { weight: saved.weight, grind: saved.grind, warehouse: saved.warehouse }
  const pack =
    product.variants.find((v) => v.stock && v.weight === 250) ||
    product.variants.find((v) => v.stock) ||
    product.variants[0]
  const warehouse = warehouses.find((w) => pack.stock_by_warehouse[w.value]) || warehouses[0]
  return { weight: pack.weight, warehouse: warehouse.value, grind: product.grinds[0] ?? null }
}

export default function ProductCard({ product }) {
  const { filters, cart, dispatch } = useShop()
  const [options, setOptions] = useState(() => defaults(product, cart, filters.warehouse))
  const item = { id: product.id, product, ...options }
  const existing = cart.find((line) => key(line) === key(item))
  const pack = variant(item)
  const stock = available(item, cart)
  const add = () => dispatch({ type: 'put', line: { ...item, quantity: 1, selected: true } })
  return (
    <article className={s.card}>
      <div className={s.top}>
        <div className={s.meta}>
          <span>{label(filters.category, product.category)}</span>
          <Icon name="star" alt="Рейтинг" />
          {product.rating}
          <Icon name="reviews" alt="Отзывы" />
          {product.reviews_count}
        </div>
        <div className={s.name}>
          <h3>{product.name}</h3>
          <div>
            {badges.map(
              ([flag, text]) =>
                product[flag] && (
                  <span key={flag} data-flag={flag}>
                    {text}
                  </span>
                ),
            )}
          </div>
        </div>
        <div className={s.process}>{label(filters.processing, product.processing)}</div>
      </div>
      <div className={s.detail}>
        <div className={s.photo}>
          <img src={photo(product)} alt={product.name} width="180" height="180" />
          <span className={s.score} title={'Оценка качества ' + product.cupping_score}>
            {product.cupping_label}
          </span>
        </div>
        <p>{product.description}</p>
        <div className={s.meters}>
          <Meter title="Плотность" score={product.body_score} />
          <Meter title="Кислотность" score={product.acidity_score} />
        </div>
      </div>
      <div className={s.stock} aria-live="polite">
        <span>{stock ? 'В наличии ' + stock + ' уп.' : 'Нет в наличии'}</span>
        {(!!existing?.quantity || !stock) && <span>{rub(pack.price)} за уп.</span>}
      </div>
      <Options item={item} onChange={(change) => setOptions({ ...options, ...change })} />
      <div className={s.actions}>
        {existing?.quantity ? (
          <Quantity item={{ ...existing, product }} />
        ) : (
          <button
            disabled={!stock}
            aria-label={'В корзину ' + product.name + ', ' + rub(pack.price)}
            onClick={add}
          >
            {pack.old_price != null && <s>{pack.old_price}</s>}
            {rub(pack.price)} <Icon name="add" />
          </button>
        )}
        <Mark id={product.id} />
        <Mark id={product.id} compare />
      </div>
    </article>
  )
}
