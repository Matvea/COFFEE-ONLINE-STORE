import { Link } from 'react-router-dom'
import s from './Message.module.css'

export default function Message({ success = false }) {
  return (
    <main className={'wrap ' + (success ? s.success : s.empty)}>
      <h2>{success ? 'Спасибо за заказ!' : 'В вашей корзине нет товаров'}</h2>
      <p>
        {success
          ? 'Мы свяжемся с вами в ближайшее время'
          : 'Мы подобрали для вас товары, которые могут быть интересны'}
      </p>
      <Link className="primary" to="/">
        Перейти в каталог
      </Link>
    </main>
  )
}
