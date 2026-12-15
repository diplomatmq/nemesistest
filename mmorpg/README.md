# Тестовый MMORPG-клиент

Отдельный тестовый сервис для браузерной версии персонажа Mini App.

## Запуск вместе с существующим тестовым Compose

```powershell
docker compose -f docker-compose.yml up -d postgres redis miniapp
docker compose -f docker-compose.mmorpg-test.yml up -d --build mmorpg
```

Откройте `http://localhost:8080`.

## Управление

- `W/A/S/D` или стрелки — движение
- `Shift` — рывок
- ЛКМ — серверная атака
- ПКМ или кнопка навыка — круговая способность
- `E` — взаимодействие
- `I` — сумка
- `C` — герой
- `M` — карта
- `Esc` — закрыть меню

## Границы безопасности

Сервис не изменяет таблицы Telegram-игры и не записывает изменения напрямую в `app_saves.data`.
Персонаж читается из `app_players` и `app_saves`, а realtime-состояние MMORPG хранится в новых таблицах `mm_*`.
