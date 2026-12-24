import { useShop } from '../hooks/useShop'
import { available, key } from '../store/cart'
import Icon from './Icon'
import s from './Options.module.css'

export function Options({ item, onChange, compact = false, disabled = false }) {
  const { filters } = useShop()
  const { product, grind, weight, warehouse } = item
  const grinds = filters.grind.filter((option) => product.grinds.includes(option.value))
  const select = (name, value, options, field) => (
    <label className={s.select}>
      <select
        aria-label={name}
        value={value ?? ''}
        disabled={disabled}
        onChange={(event) => onChange({ [field]: event.target.value })}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {!disabled && <Icon name="down" />}
    </label>
  )
  return (
    <div className={compact ? s.compact : s.options}>
      <div className={s.weights} aria-label="Вес" role="group">
        {!compact && <span>вес</span>}
        {product.variants
          .filter((v) => !disabled || v.weight === weight)
          .map((v) => (
            <button
              type="button"
              key={v.weight}
              aria-pressed={weight === v.weight}
              disabled={disabled}
              onClick={() => onChange({ weight: v.weight })}
            >
              {v.units ? v.units + ' шт.' : v.weight + ' г'}
              {v.discount_percent > 0 && <sup>−{v.discount_percent}%</sup>}
            </button>
          ))}
      </div>
      {!!grinds.length && select('Помол', grind, grinds, 'grind')}
      {select('Склад', warehouse, filters.warehouse, 'warehouse')}
    </div>
  )
}

export function Quantity({ item }) {
  const { cart, dispatch } = useShop()
  const limit = available(item, cart)
  function change(quantity) {
    if (!quantity) dispatch({ type: 'remove', key: key(item) })
    else dispatch({ type: 'put', line: { ...item, quantity } })
  }
  return (
    <div className={s.quantity}>
      <button type="button" aria-label="Уменьшить количество" onClick={() => change(item.quantity - 1)}>
        <Icon name="minus" />
      </button>
      <strong>{item.quantity}</strong>
      <button
        type="button"
        aria-label="Увеличить количество"
        disabled={item.quantity >= limit}
        onClick={() => change(item.quantity + 1)}
      >
        <Icon name="plus" />
      </button>
    </div>
  )
}

export function Mark({ id, compare = false }) {
  const shop = useShop()
  const list = compare ? 'compare' : 'favorites'
  const active = shop[list].includes(id)
  const name = compare ? (active ? 'compared' : 'compare') : active ? 'favorite' : 'heart'
  return (
    <button
      type="button"
      aria-label={compare ? 'Сравнение' : 'Избранное'}
      aria-pressed={active}
      onClick={() => shop.dispatch({ type: 'toggle', list, id })}
    >
      <Icon name={name} />
    </button>
  )
}
