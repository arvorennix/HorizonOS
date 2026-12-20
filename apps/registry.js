/**
 * apps/registry.js — the HorizonOS app catalogue.
 * Each app lives in its own folder: apps/<id>/app.js with apps/icons/<id>.png.
 */
import appStore from './app-store/app.js';
import calendar from './calendar/app.js';
import camera from './camera/app.js';
import clock from './clock/app.js';
import customizer from './customizer/app.js';
import gameCenter from './game-center/app.js';
import games from './games/app.js';
import home from './home/app.js';
import music from './music/app.js';
import news from './news/app.js';
import notes from './notes/app.js';
import photos from './photos/app.js';
import pictureFrame from './picture-frame/app.js';
import reminders from './reminders/app.js';
import settings from './settings/app.js';
import tips from './tips/app.js';
import weather from './weather/app.js';

export const APPS = [
  appStore, calendar, camera, clock, customizer, gameCenter, games, home,
  music, news, notes, photos, pictureFrame, reminders, settings, tips, weather,
];

export const APP_MAP = Object.fromEntries(APPS.map((app) => {
  app.icon = `apps/icons/${app.id}.png`;
  return [app.id, app];
}));

export function getApp(id) {
  return APP_MAP[id] || null;
}
