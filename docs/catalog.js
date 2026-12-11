import { inventory, freshInventory, meatInventory } from './assets/seed-catalog.mjs';

const sampleSkus = ['BO-SAP','CA-ROT','CA-HOI','THIT-HEO-XAY','BO-HOP','TRUNG-GA'];
const catalog = [...inventory,...freshInventory,...meatInventory];
const products = sampleSkus.map(sku => catalog.find(row => row[0] === sku)).filter(Boolean);
const currency = new Intl.NumberFormat('vi-VN', {style:'currency',currency:'VND'});
const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().trim();
const grid = document.querySelector('#items'), field = document.querySelector('#find');
function label(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}
function card([sku,name,category,unit,,price]) {
  const item=document.createElement('article'),photo=document.createElement('img'),body=document.createElement('div');
  item.className='card';
  photo.src='./assets/'+sku.toLowerCase()+'.webp';
  photo.alt=name; photo.loading='lazy';
  body.append(label('small',category+' · '+unit),label('h3',name),label('strong',currency.format(price)));
  item.append(photo,body);
  return item;
}
function render() {
  const terms = normalize(field.value).split(/\s+/).filter(Boolean);
  const matches = products.filter(([sku,name,category]) => {
    const text = normalize([sku,name,category].join(' '));
    return terms.every(term=>text.includes(term));
  });
  grid.replaceChildren(...matches.map(card));
  document.querySelector('#count').textContent = matches.length ? matches.length+' sản phẩm' : 'Không có sản phẩm mẫu phù hợp.';
}
field.addEventListener('input',render);
render();
