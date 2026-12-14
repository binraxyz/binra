# BINRA — контракты

BINRA — DLMM-биржа для Robinhood Chain (chain id 4663). Ядро — форк Liquidity Book v2.2 от LFJ (Trader Joe), лицензия MIT (файл `LICENSE`, Copyright (c) 2022 Joemart Ltd — должен остаться в репозитории).

## Что взято из Liquidity Book без изменений
`src/LBFactory.sol`, `LBPair.sol`, `LBRouter.sol`, `LBQuoter.sol`, `LBToken.sol` и библиотеки. Это проверенный и аудированный код; мы его не трогаем, чтобы не плодить риски.

## Что добавлено BINRA
| Файл | Что делает |
|---|---|
| `src/binra/BinraLimitOrders.sol` | Лимитные ордера через корзины. ASK — продать токен X по цене корзины выше текущей, BID — купить X ниже текущей. Ордера одной корзины объединяются в партию; когда цена прошла корзину, кто угодно вызывает `execute` (бот/кипер), и исполнение фиксируется. Затем `claim`. Неисполненный ордер можно `cancel`. Пока цена проходит через корзину, ордер ещё и зарабатывает комиссии. |
| `src/binra/BinraLens.sol` | Чтение пулов, корзин и позиций пользователя одним вызовом (для сайта и бота). |
| `script/DeployBinra.s.sol` | Деплой всего набора на Robinhood Chain: фабрика, реализация пары, роутер, квотер, Lens, LimitOrders, котируемые активы WETH и USDG, 12 пресетов шага корзины (1–200 б.п.), все открыты для всех. |
| `test/binra/BinraLimitOrders.t.sol` | Тесты лимитных ордеров и Lens. |

## Параметры по умолчанию
- Доля протокола: 10% от комиссии свопа (`PROTOCOL_SHARE=1000`, максимум 2500). У Polynium 5%. Меняется переменной окружения или позже через `setFeesParametersOnPair`.
- Флеш-займы: 0,0005%.
- Базовая комиссия = шаг корзины × baseFactor / 10 000 (см. таблицу в скрипте): от 0,02% (шаг 1) до 1% (шаг 200).

## Тесты
```
forge test --no-match-path "test/integration/*" --no-match-contract GetOracleLength
```
Результат на 14.12.2026: 322 теста пройдено, 0 провалено (включая 8 тестов BINRA). Тесты в `test/integration` и `GetOracleLength` требуют форка Avalanche и к нам не относятся.

## Деплой
Нужен Foundry (`curl -L https://foundry.paradigm.xyz | bash && foundryup`) на вашем VPS.

```bash
# зависимости уже лежат в lib/
export DEPLOYER_PRIVATE_KEY=0x...      # отдельный кошелёк только для деплоя
export FEE_RECIPIENT=0x...             # куда идут комиссии протокола
export OWNER=0x...                     # лучше мультисиг (Safe); примет владение через acceptOwnership()

forge script script/DeployBinra.s.sol --rpc-url robinhood --broadcast --slow
```
Адреса сохранятся в `deployments/<chainId>.json` — этот файл потом кладётся в сайт и бота.

Публичный RPC ограничен по частоте; для продакшна берите Alchemy, Chainstack или QuickNode.

## Верификация
- robin.etherscan.io: `forge verify-contract <адрес> <Контракт> --chain 4663 --etherscan-api-key $ETHERSCAN_API_KEY --watch`
- Blockscout: `forge verify-contract <адрес> <Контракт> --verifier blockscout --verifier-url https://robinhoodchain.blockscout.com/api/`

Обычно всё это делает `deploy/install.sh` автоматически.

## Перед публичным запуском
1. Независимое ревью `src/binra/*` (ядро LB уже аудировано, наш код — нет).
2. Владелец фабрики — мультисиг, не горячий ключ.
3. Кипер для `execute` лимитных ордеров (встроен в Telegram-бота).
