import { useState } from 'react'
import { rub } from '../utils/format'
import s from './Summary.module.css'

export default function Summary({ totals, agreed, onAgree, disabled, onProceed, children, error }) {
  const [terms, setTerms] = useState(false)
  const { goods, weekly, shipping, discount, promo, total } = totals
  function link(label) {
    return (
      <button type="button" aria-expanded={terms} onClick={() => setTerms(!terms)}>
        {label}
      </button>
    )
  }
  return (
    <aside className={s.summary}>
      <div className={s.body}>
        <h2>
          К оплате <span>{rub(total)}</span>
        </h2>
        <div className={s.rows}>
          <p>
            Товары <strong>{rub(goods)}</strong>
          </p>
          <p>
            Доставка <strong>{rub(shipping)}</strong>
          </p>
          {children && (
            <>
              <p>
                Скидка на сорт недели{' '}
                <strong>
                  {weekly ? '−' : ''}
                  {rub(weekly)}
                </strong>
              </p>
              {children}
              {!!promo && (
                <p>
                  Скидка по промокоду <strong>−{rub(promo)}</strong>
                </p>
              )}
            </>
          )}
          <p>
            Сумма скидки <strong>{rub(discount)}</strong>
          </p>
          <p>
            Общая сумма заказа <strong>{rub(total)}</strong>
          </p>
        </div>
        <div>
          <div className={s.agree}>
            <input
              type="checkbox"
              id="agreement"
              aria-label="Согласен с условиями"
              checked={agreed}
              onChange={(e) => onAgree(e.target.checked)}
            />
            <span>
              <label htmlFor="agreement">Согласен с </label>
              {link('условиями обработки данных')}, {link('пользовательского соглашения')} и{' '}
              {link('оферты')}
            </span>
          </div>
          {terms && (
            <p className={s.terms}>
              Учебный магазин. Заказ, доставка и оплата демонстрационные. Данные формы не сохраняются и
              не отправляются. Используйте вымышленные данные.
            </p>
          )}
          {error && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
        </div>
      </div>
      <button
        className="primary"
        type={onProceed ? 'button' : 'submit'}
        disabled={disabled}
        onClick={onProceed}
      >
        Оформить заказ
      </button>
    </aside>
  )
}
