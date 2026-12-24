const icons = {
  logo: 'bd50c27b96779e66.png',
  cart: 'fb16a51d927ad330.svg',
  search: 'b08267ae1cb6d246.svg',
  filters: '9e2884871275eee4.svg',
  up: '6cc2f729a3dbd8b5.svg',
  sort: 'f6549c32dc70352d.svg',
  prev: 'fecf81819d3406d5.svg',
  next: 'a9f84065e8a08d50.svg',
  down: '3c7e0443c5b2deed.svg',
  heart: '41f4eedcf2727db4.svg',
  favorite: 'favorite.png',
  compare: 'e3cb2927f6fd0ecb.svg',
  compared: '92e1947e1e8e005f.svg',
  add: 'a0be763ee8e3d7c6.svg',
  star: '921a6304864c63b0.svg',
  reviews: 'f51af58843e45168.svg',
  minus: '3d0bef87bbdeeae8.svg',
  plus: '025f4336e1f0d7b3.svg',
  info: 'info.png',
  trash: 'trash.png',
  replace: 'replace.png',
  dot: '5032c39e023bec7d.svg',
  pale: '05760f6e42cca816.svg',
}
export default function Icon({ name, size = 16, alt = '' }) {
  return (
    <img
      alt={alt}
      width={size}
      height={size}
      src={new URL(`../../design/assets/${icons[name]}`, import.meta.url).href}
    />
  )
}
