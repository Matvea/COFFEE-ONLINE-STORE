import { Navigate, Route, Routes } from 'react-router-dom'
import { Footer, Header, Title } from './components/Layout'
import { useShop } from './hooks/useShop'
import { chosen, count } from './store/cart'
import Catalog from './pages/Catalog'
import Cart from './pages/Cart'
import Checkout from './pages/Checkout'
import Message from './pages/Message'

export default function App() {
  const { ready, error, notice, cart, agreed, dispatch } = useShop()
  const canOrder = agreed && chosen(cart).length > 0
  return (
    <>
      <Header count={count(cart)} />
      {notice && (
        <div role="status" className="notice wrap">
          {notice}
          <button onClick={() => dispatch({ type: 'notice', text: '' })}>Закрыть</button>
        </div>
      )}
      {!ready ? (
        <main className="wrap">
          {error ? (
            <div role="alert" className="notice">
              Не удалось загрузить данные магазина.
              <button onClick={() => dispatch({ type: 'retry' })}>Повторить</button>
            </div>
          ) : (
            <p role="status">Загрузка…</p>
          )}
        </main>
      ) : (
        <Routes>
          <Route path="/" element={<Catalog />} />
          <Route
            path="/cart"
            element={
              <>
                <Title>Корзина</Title>
                <Cart />
              </>
            }
          />
          <Route
            path="/checkout"
            element={
              canOrder ? (
                <>
                  <Title>Оформление заказа</Title>
                  <Checkout />
                </>
              ) : (
                <Navigate to="/cart" replace />
              )
            }
          />
          <Route
            path="/success"
            element={
              <>
                <Title>Оформление заказа</Title>
                <Message success />
              </>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
      <Footer />
    </>
  )
}
