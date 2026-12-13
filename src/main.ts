import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';

// Google Fonts carrega em runtime para nunca bloquear a primeira pintura;
// falha silenciosa offline (fallbacks do CSS assumem).
const fontsLink = document.createElement('link');
fontsLink.rel = 'stylesheet';
fontsLink.href =
  'https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600;700&family=Roboto:ital,wght@0,300;0,400;0,500;0,700;1,400&family=Source+Code+Pro:wght@400;600&display=swap';
document.head.appendChild(fontsLink);

mount(App, {
  target: document.getElementById('app')!
});

