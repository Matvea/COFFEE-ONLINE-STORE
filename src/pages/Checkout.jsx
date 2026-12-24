import { startTransition, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { deliveries, payments, promoCodes } from '../config/shop'
import { submitOrder } from '../api/orders'
import { useShop } from '../hooks/useShop'
import { chosen, key } from '../store/cart'
import { selection } from '../store/storage'
import { totals } from '../utils/order'
import { validate } from '../utils/validation'
import PhoneInput from '../components/PhoneInput'
import Summary from '../components/Summary'
import s from './Checkout.module.css'

function Field({ name, label, type = 'text', error, multiline }) {
  const Control = multiline ? 'textarea' : type === 'tel' ? PhoneInput : 'input'
  return (
    <label className={multiline ? s.wide : s.field}>
      <Control
        name={name}
        rows={multiline ? 1 : undefined}
        type={multiline ? undefined : type}
        aria-label={label}
        aria-invalid={!!error}
        aria-describedby={error ? name + '-error' : undefined}
        placeholder={type === 'tel' ? '+7 (123) 456-78-90' : ' '}
        maxLength={multiline ? 1000 : 150}
        list={name === 'city' ? 'cities' : undefined}
      />
      <span>{label}</span>
      {error && (
        <small id={name + '-error'} className="error">
          {error}
        </small>
      )}
    </label>
  )
}

function Choices({ title, name, options, value, onChange, subtotal }) {
  return (
    <section className="panel stack">
      <h2>{title}</h2>
      <div className={s.choices}>
        {options.map((option) => (
          <label key={option.id}>
            <input
              type="radio"
              name={name}
              value={option.id}
              checked={value === option}
              disabled={subtotal < option.minimum}
              onChange={() => onChange(option)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </section>
  )
}

function Promo({ value, onApply }) {
  const [text, setText] = useState('')
  const [message, setMessage] = useState('')
  function apply() {
    const code = text.trim().toUpperCase()
    if (value) {
      onApply('')
      setText('')
      setMessage('Промокод отменён')
    } else if (Object.hasOwn(promoCodes, code)) {
      const reset = onApply(code)
      setMessage(
        'Промокод применён. Скидка ' +
          promoCodes[code] +
          '%' +
          (reset ? '. Сумма ниже порога. Проверьте условия доставки.' : ''),
      )
    } else setMessage('Промокод не найден')
  }
  return (
    <div>
      <div className={s.promo}>
        <input
          placeholder="Введите промокод"
          aria-label="Введите промокод"
          value={text}
          readOnly={!!value}
          onChange={(e) => {
            setText(e.target.value)
            setMessage('')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              apply()
            }
          }}
        />
        <button className="primary" type="button" onClick={apply}>
          {value ? 'Отменить' : 'Применить'}
        </button>
      </div>
      {message && (
        <small role="status" className={value ? s.applied : 'error'}>
          {message}
        </small>
      )}
    </div>
  )
}

export default function Checkout() {
  const { cart, split, dispatch, orderGift } = useShop()
  const navigate = useNavigate()
  const [errors, setErrors] = useState({})
  const [agreed, setAgreed] = useState(true)
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState('')
  const [delivery, setDelivery] = useState(deliveries[0])
  const [payment, setPayment] = useState(payments[0])
  const requestKey = useRef(null)
  const selected = chosen(cart)
  const amounts = totals(selected, split, delivery, code)

  function resetKey() {
    requestKey.current = null
  }

  function setPromo(next) {
    resetKey()
    const reset = totals(selected, split, delivery, next).subtotal < delivery.minimum
    if (reset) setDelivery(deliveries[0])
    setCode(next)
    return reset
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form))
    const issues = validate(data, agreed)
    setErrors(issues)
    const first = Object.keys(issues)[0]
    if (first) {
      if (first !== 'agreed') form.elements.namedItem(first).focus()
      return
    }
    const {
      firstName,
      lastName,
      phone,
      email,
      comment,
      city,
      street,
      house,
      flat,
      intercom,
      entrance,
      floor,
      courier,
    } = data
    setBusy(true)
    const idempotencyKey = requestKey.current ?? (requestKey.current = crypto.randomUUID())
    try {
      await submitOrder(
        {
          customer: { firstName, lastName, phone: phone.replace(/[^+0-9]/g, ''), email },
          address: { city, street, house, flat, intercom, entrance, floor, courier },
          comment,
          items: selected.map(selection),
          split,
          delivery: delivery.id,
          payment: payment.id,
          gift: orderGift,
          promoCode: code,
          consent: agreed,
        },
        idempotencyKey,
      )
      // Обновление корзины и переход должны произойти вместе, иначе сработает защита /checkout.
      startTransition(() => {
        dispatch({ type: 'ordered', keys: selected.map(key) })
        navigate('/success', { replace: true })
      })
    } catch (error) {
      setBusy(false)
      if (error?.status === 409) {
        requestKey.current = null
        dispatch({
          type: 'refresh',
          notice:
            'Часть товаров уже закончилась. Мы обновили корзину — измените заказ и попробуйте снова.',
        })
        setErrors({ submit: 'Часть товаров уже закончилась. Проверьте состав заказа.' })
      } else {
        setErrors({ submit: 'Не удалось оформить заказ. Попробуйте ещё раз.' })
      }
    }
  }

  return (
    <main className="wrap">
      <form
        className="columns"
        autoComplete="off"
        noValidate
        onSubmit={submit}
        onInput={(e) => {
          resetKey()
          const name = e.target.name
          if (errors[name]) setErrors({ ...errors, [name]: '' })
        }}
      >
        <div className="stack">
          <section className="panel stack">
            <h2>Получатель</h2>
            <div className={s.fields}>
              <Field label="Имя" name="firstName" error={errors.firstName} />
              <Field label="Фамилия" name="lastName" error={errors.lastName} />
              <Field type="tel" label="Телефон" name="phone" error={errors.phone} />
              <Field type="email" label="Электронная почта" name="email" error={errors.email} />
            </div>
          </section>
          <section className="panel stack">
            <h2>Комментарий к заказу</h2>
            <Field label="Напишите комментарий" name="comment" multiline />
          </section>
          <section className="panel stack">
            <h2>Адрес доставки</h2>
            <div className={s.fields}>
              <Field label="Город" name="city" error={errors.city} />
              <datalist id="cities">
                <option value="г. Алматы" />
              </datalist>
              <div className={s.street}>
                <Field label="Улица" name="street" error={errors.street} />
                <Field label="Дом" name="house" error={errors.house} />
              </div>
              <div className={s.pair}>
                <Field label="Кв/офис" name="flat" />
                <Field label="Домофон" name="intercom" />
              </div>
              <div className={s.pair}>
                <Field label="Подъезд" name="entrance" />
                <Field label="Этаж" name="floor" />
              </div>
              <Field label="Комментарий курьеру" name="courier" multiline />
            </div>
          </section>
          <Choices
            title="Условия доставки"
            name="delivery"
            options={deliveries}
            value={delivery}
            onChange={(option) => {
              resetKey()
              setDelivery(option)
            }}
            subtotal={amounts.subtotal}
          />
          <Choices
            title="Способ оплаты"
            name="payment"
            options={payments}
            value={payment}
            onChange={(option) => {
              resetKey()
              setPayment(option)
            }}
          />
        </div>
        <Summary
          totals={amounts}
          agreed={agreed}
          onAgree={(value) => {
            resetKey()
            setAgreed(value)
            setErrors({ ...errors, agreed: '' })
          }}
          disabled={busy}
          error={errors.agreed || errors.submit}
        >
          <Promo value={code} onApply={setPromo} />
        </Summary>
      </form>
    </main>
  )
}
