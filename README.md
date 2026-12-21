# Лабораторная работа № 6 — вариант 23

**Выполнил:** Ярбулдыев Ислам Рахимович  
**Группа:** БАС2301

[Отдельный отчёт по работе (PDF)](./report.pdf)

## Запуски GitHub Actions

| Этап | Коммит | Результат e2e | Запуск |
| --- | --- | --- | --- |
| А. Исходный запуск | `381021f` | 5 passed, 0 failed | [Открыть](https://github.com/islam104/6/actions/runs/50881523446) |
| Б. Учебная ошибка | `073f571` | 4 passed, 1 failed (T02) | [Открыть](https://github.com/islam104/6/actions/runs/50882022715) |
| В. Исправление | `30c6eb7` | 5 passed, 0 failed | [Открыть](https://github.com/islam104/6/actions/runs/50882460762) |

## Установка и запуск

Требуются Node.js, npm и Git. Укажите значения переменных `STUDENT_NAME` и `STUDENT_GROUP` в локальной оболочке или настройте их как secrets репозитория GitHub Actions.

```bash
npm ci
npx playwright install chromium
npx playwright --version
npx playwright test --project=chromium --list
npx playwright test --project=chromium
npx playwright show-report playwright-report
```

Локально установлена версия Playwright 1.66.0. В CI используется образ `mcr.microsoft.com/playwright:v1.66.0-noble`.

## GitHub Actions

Workflow `.github/workflows/playwright.yml` запускается при push. Задание `collect` выводит версии Node.js, npm и Playwright, формирует `tests-list.txt` и сохраняет его как артефакт на 7 дней. Задание `e2e` запускает браузерные тесты Chromium с одним worker.

Для `e2e` настроены secrets `STUDENT_NAME` и `STUDENT_GROUP`; их значения не хранятся в репозитории. Перед каждым тестом API сбрасывает личное пространство студента: очищает корзину и историю заказов и восстанавливает остатки товаров.

**Ограничение:** команда `e2e` содержит `--grep-invert 'T06:'`, поэтому T06 виден в списке `collect`, но не выполняется. Успешные запуски А и В подтверждают только T01–T05. Задание варианта 23 из T06 и подсчёт заказов в CI не подтверждены.

## Контролируемое падение

В запуске Б в T02 вместо ожидаемого заголовка «Термокружка» временно ожидался заголовок «Учебная ошибка». Проверка видимости не прошла. В запуске В исходное ожидание «Термокружка» восстановлено, после чего T01–T05 прошли.
