import { useRef } from 'react'

const digitsOnly = (text) => text.replace(/\D/g, '')

function formatPhone(digits) {
  if (!digits) return ''
  let result = '+7 (' + digits.slice(0, 3)
  if (digits.length > 3) result += ') ' + digits.slice(3, 6)
  if (digits.length > 6) result += '-' + digits.slice(6, 8)
  if (digits.length > 8) result += '-' + digits.slice(8, 10)
  return result
}

export default function PhoneInput(props) {
  const previous = useRef('')

  function mask(event) {
    const input = event.currentTarget
    const raw = input.value
    const caret = input.selectionStart
    const type = event.nativeEvent.inputType
    const deleting = type?.startsWith('delete')
    const numbers = digitsOnly(raw)
    const hasPrefix = raw.startsWith('+7') || /^[78]\d{10}$/.test(numbers)
    let local = hasPrefix ? numbers.slice(1) : numbers
    let index = Math.max(0, digitsOnly(raw.slice(0, caret)).length - Number(hasPrefix))

    // Удаление разделителя клавишей Backspace или Delete захватывает соседнюю цифру.
    if (
      deleting &&
      local &&
      formatPhone(local) === previous.current &&
      raw.length < previous.current.length
    ) {
      if (type === 'deleteContentBackward') index = Math.max(0, index - 1)
      local = local.slice(0, index) + local.slice(index + 1)
    }

    let formatted = formatPhone(local)
    if (!deleting && !local && raw.startsWith('+')) formatted = hasPrefix ? '+7' : '+'
    input.value = formatted
    previous.current = formatted
    const position =
      caret === raw.length ? formatted.length : Math.max(4, formatPhone(local.slice(0, index)).length)
    input.setSelectionRange(position, position)
  }

  return <input {...props} type="tel" inputMode="tel" maxLength={18} onInput={mask} />
}
