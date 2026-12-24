import { useNavigate } from 'react-router-dom'
import { photo } from '../api/catalog'
import { useShop } from '../hooks/useShop'
import { useGift } from '../hooks/useGift'
import { chosen, count, key, variant, available } from '../store/cart'
import { selection } from '../store/storage'
import { totals, dispatchDate } from '../utils/order'
import { countText, rub } from '../utils/format'
import Summary from '../components/Summary'
import Icon from '../components/Icon'
import { Mark, Options, Quantity } from '../components/Options'
import Message from './Message'
import s from './Cart.module.css'

function CartLine({ item, selected, gift }) {
  const { dispatch, cart, split } = useShop()
  const { product, quantity, id } = item
  const pack = variant(item)
  const inStock = !!quantity && !!pack
  function update(options) {
    const line = {
      ...item,
      ...options,
      quantity: quantity || 1,
      selected: quantity ? item.selected : true,
    }
    dispatch({ type: 'put', line, previous: key(item) })
  }
  function remove() {
    if (gift) gift.change(false)
    else dispatch({ type: 'remove', key: key(item) })
  }
  const name = product?.name || 'Товар больше недоступен'
  return (
    <article className={s.line}>
      {!gift && (
        <span className={s.date}>
          {inStock ? 'Отправка со склада ' + dispatchDate(item, selected, split) : 'Нет в наличии'}
        </span>
      )}
      <div className={s.photo}>
        {product && <img src={photo(product)} alt={name} width="96" height="96" />}
        <input
          type="checkbox"
          aria-label={gift ? 'Выбрать подарок' : 'Выбрать ' + name}
          disabled={!inStock}
          checked={gift ? gift.includeGift : item.selected}
          onChange={(e) =>
            gift
              ? gift.change(e.target.checked)
              : dispatch({ type: 'select', key: key(item), checked: e.target.checked })
          }
        />
      </div>
      <h3>{name}</h3>
      <div className={s.price}>
        {gift ? (
          <h3>Подарок</h3>
        ) : inStock ? (
          <>
            <Quantity item={item} />
            <div>
              {pack.old_price != null && <s>{rub(pack.old_price * quantity)}</s>}
              <strong>{rub(pack.price * quantity)}</strong>
            </div>
          </>
        ) : (
          pack &&
          available(item, cart) > 0 && <button onClick={() => update({})}>Вернуть в корзину</button>
        )}
      </div>
      <div className={s.options}>
        {product && <Options compact disabled={!!gift} item={item} onChange={update} />}
      </div>
      <div className={s.actions}>
        {gift && (
          <button disabled={!gift.replace} onClick={gift.replace}>
            Заменить <Icon name="replace" />
          </button>
        )}
        {product && <Mark id={id} />}
        <button aria-label={gift ? 'Убрать подарок' : 'Удалить ' + name} onClick={remove}>
          <Icon name="trash" />
        </button>
      </div>
    </article>
  )
}

function FilledCart() {
  const { cart, split, agreed, dispatch } = useShop()
  const gift = useGift()
  const navigate = useNavigate()
  const selected = chosen(cart)
  const differentDates = new Set(selected.map((item) => item.warehouse)).size > 1
  const all = !!selected.length && selected.length === cart.filter((item) => item.quantity).length
  function proceed() {
    dispatch({
      type: 'checkout',
      gift: gift.includeGift && gift.current ? selection(gift.current) : null,
    })
    navigate('/checkout')
  }

  return (
    <main className="wrap columns">
      <section className="panel stack">
        <div className={s.heading}>
          <h2>
            Ваша корзина <span>{countText(count(cart))}</span>
          </h2>
          <button onClick={() => dispatch({ type: 'clear' })}>
            Очистить корзину{' '}
            <span>
              <Icon name="trash" />
            </span>
          </button>
        </div>
        {differentDates && (
          <div className={s.info}>
            <Icon name="info" size={24} />
            <p>
              В вашей корзине находятся товары с разными сроками поставки, отгрузка будет запланирована
              на самую позднюю дату. Вы можете разбить заказ на части если хотите получить часть товаров
              раньше
            </p>
          </div>
        )}
        <div className={s.delivery}>
          {['Доставить все одним заказом после обжарки', 'Доставить разными заказами по готовности'].map(
            (text, i) => (
              <label key={text}>
                <input
                  type="radio"
                  name="split"
                  checked={split === !!i}
                  onChange={() => dispatch({ type: 'split', value: !!i })}
                />
                {text}
              </label>
            ),
          )}
        </div>
        <label className={s.all}>
          <input
            type="checkbox"
            checked={all}
            onChange={(e) => dispatch({ type: 'select', checked: e.target.checked })}
          />
          Выбрать все
        </label>
        {cart.map((item) => (
          <CartLine item={item} key={key(item)} selected={selected} />
        ))}
        {!!selected.length &&
          gift.current &&
          (gift.includeGift ? (
            <CartLine item={gift.current} gift={gift} />
          ) : (
            <button className={s.returnGift} onClick={() => gift.change(true)}>
              Вернуть подарок
            </button>
          ))}
        {gift.failed && (
          <div className="notice" role="alert">
            Не удалось загрузить подарки.
            <button onClick={gift.reload}>Повторить</button>
          </div>
        )}
      </section>
      <Summary
        totals={totals(selected, split)}
        agreed={agreed}
        onAgree={(checked) => dispatch({ type: 'agree', checked })}
        disabled={!selected.length || !agreed || gift.loading}
        onProceed={proceed}
      />
    </main>
  )
}

export default function Cart() {
  const { cart } = useShop()
  return cart.length ? <FilledCart /> : <Message />
}
