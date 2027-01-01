# @service/product — RFC implementation

Новое приложение сервиса управления товарами. Предыдущая реализация сохранена
в `../_service` как reference и не является источником целевых бизнес-правил.

Источник принятых решений: workspace `agent/docs/rfc-product-constructor.md`.
Область реализации и проверки: `../../REWRITE-CONTRACT.md`.

- Следовать ООП и соглашениям NestJS старого сервиса: DTO-классы,
  `class-validator`/`class-transformer`, injectable services и регистрация через
  modules. Не заменять DTO ручными проверками типов и собственными парсерами.
- Транспортные DTO принадлежат `controller/dto`, один контракт на файл. Сервисы
  и репозитории не импортируют DTO; controller переводит их в команды приложения.
- Только каталог: примитивы, типы, товары, варианты, значения и связи изображений.
- Категории, склад, учет, цены, резервы и заказы принадлежат другим сервисам.
- Property, PropertyOption, Unit и Brand идентифицируются ручными кодами.
  ProductType, Product и Variant используют UUID; Image сохраняет UUID внешнего
  файла. Не добавлять Product/Variant дополнительный `code`.
- Unit хранит необязательное `description` в PostgreSQL `text`. При PATCH omission
  сохраняет описание, `null` или пустая строка очищает; изменение учитывает версию.
- Property возвращает `unitCode` для идентификации и nullable `unit` из справочника
  (code, name, symbol, description, version, timestamps). Связь загружается в чтениях
  свойств, шаблонов, товаров, вариантов и интеграционных снимках. Обозначение для UI —
  `unit.symbol`; gateway не подставляет код и не содержит словаря переводов.
- Product/Variant никогда не удаляются: active/archived, редактирование архива
  разрешено; состояние родителя не переписывает личные состояния вариантов.
- Архивирование после записи Product передаёт полный снимок в Store через
  store.catalog.synchronizeSnapshot и ожидает подтверждение. Product.updated
  остаётся надёжным асинхронным путём того же каскада. Уже архивная запись допускает
  безопасный повтор доставки без новой версии/outbox. AMQP_STORE_SRV_COMMAND_QUEUE
  обязателен. archiveImpact получает использование из Store; подтверждение принадлежит UI.
- Обычные getAll/getByUuid/variant.getAll/variant.getByUuid исключают archived в SQL,
  включая вложенные варианты и EXISTS по их свойствам, до курсорной пагинации.
  Архивный UUID в обычном чтении даёт NotFound; status=archived не открывает архив.
  Полный catalog.v2.product.getSnapshot предназначен для интеграционного recovery,
  outbox и подготовки разрешённых изменений. В публичные gateway он не выведен.
- VariantImage хранит собственные source/path/fileName и локальный imageUuid; общей File-проекции нет.
- Product возвращает `brandCode` для идентификации и вложенный `brand` с данными
  справочника и изображениями. Бренд загружается в списке, карточке (включая
  `withEmptyProperties=false`) и полных снимках; подпись в UI — `brand.name`.
- Brand.image — OneToOne к BrandImage с уникальным brand_code. Отдельная запись хранит source/path/fileName. Замена ссылки не удаляет S3 и не публикует cleanup. Variant.images — OneToMany.
- Required/multiple задаются полем типа; Property определяет вид значения и единицу.
- Дробные характеристики Product/Variant хранятся в `numeric` без фиксированного
  масштаба. Миграция `UseVariableDecimalScale` приводит старые значения к краткой
  записи; общая PostgreSQL-функция `normalize_property_decimal` через триггеры обеих
  таблиц делает это для новых INSERT/UPDATE. В коде сервисов и клиентов нули не обрезаются.
  `valueDecimal` остаётся строкой; прежние границы числа сохраняются CHECK-ограничением.
- При удалении поля типа назначения и значения удаляются каскадно.
- Product создается для одного неизменяемого ProductType; смена typeUuid при PATCH не поддерживается.
- Product разрешено создавать без вариантов. Каждый Variant добавляется отдельным процессом; прежнее атомарное создание с variants сохраняет совместимость. PATCH явный, omission не archive.
- Полные снимки Product читаются через ProductSnapshotService с relationLoadStrategy query. Не добавлять nested SQL order: он возвращает перемножающие JOIN. Сортировка загруженных коллекций сохраняет прежний контракт.
- Variant mutations сохраняют полный Product в ответе и product.updated schemaVersion=4; узкие getAll/getByUuid вариантов не заменяют интеграционный снимок.
- Команды проверяют актуальность сущности и структуры типа; Variant mutations
  не должны обходить проверку версии товарного агрегата.
- `synchronize: false`; изменения схемы только явными миграциями. Старую БД
  и очереди нового несовместимого контракта нельзя переключать неявно.
- Опции принадлежат Property типа OPTIONS. Не добавлять отдельный справочник
  списков и не вводить удаление используемой опции без нового решения RFC.
- Общая outbox-инфраструктура принадлежит `../library/sellgar.outbox.library`;
  расширение ее контракта требует согласованной области задачи.
- File consumer/inbox и catalog.v2.image.* удалены. Собственные события Product пишутся через ProductOutboxModule в доменной транзакции.
- Проверять реальные бизнес-правила, транзакции, FK и негативные сценарии;
  успешная сборка сама по себе не подтверждает поведение БД.

## Поиск товаров

- `getAll.term` использует PostgreSQL FTS, один `product.search_vector` и один
  GIN-индекс `product_search_vector_idx`. Вектор не входит в публичную Entity.
- Документ содержит только название товара (вес A), название бренда и названия
  активных вариантов (вес B). Описания, свойства, коды/UUID, изображения и данные
  Store не индексируются этим поиском.
- `product_search_query` сочетает поиск по началу слова (`simple`) и русские
  словоформы (`russian`); несколько слов соединяются через AND. SQL получает term
  параметром. Выдача сортируется по релевантности, затем UUID для стабильной пагинации.
- Миграция поддерживает вектор триггерами на product.name/brand_code,
  variant.name/status/product_uuid и brand.name. Изменения описаний и свойств
  вектор не пересчитывают. Версии агрегатов, timestamps и outbox этим не меняются.
- Проверка на реальном PostgreSQL запускается из `service`:
  `PRODUCT_SEARCH_DATABASE_TESTS=1 node --env-file=.env ../node_modules/jest/bin/jest.js product-fulltext.integration.spec.ts --runInBand`.
  Тест создает отдельную схему в транзакции и откатывает ее вместе с данными.
  Обычный unit-run этот тест пропускает, не подключаясь к БД.

Проверки из `code/`: `yarn build:product_srv`.
Из `code/service`: `yarn test --runInBand`.

## Поиск и сортировка свойств

- `catalog.v2.property.getAll` принимает `search` (до 256 символов), `sortBy`,
  `sortDirection`, `limit`, `nextToken`; ответ остаётся `items/meta`, без COUNT.
- `property.search_vector` — STORED generated column по названию (вес A), коду
  (B) и описанию (C), с GIN. Документ и `property_search_query` явно приводят
  текст к нижнему регистру с ICU `und-x-icu`: локаль базы C не нормализует
  кириллический регистр. Запрос переиспользует разбор слов `product_search_query`
  (префиксы и русские словоформы). Изменение исходных полей обновляет документ.
- `sortBy`: name, code, createdAt, updatedAt, relevance. Без поиска по умолчанию
  name/asc, с поиском relevance/desc. relevance без search отклоняется.
  Имена SQL-колонок выбирает repository из закрытого набора. Последний ключ —
  уникальный code; текст, поле и направление входят в контекст HMAC-курсора.
- Индексы (name, code), (created_at, code), (updated_at, code) поддерживают
  обычные сортировки. Поисковые результаты после загрузки связей сохраняют
  порядок страницы; вложенные options/extras не обрезаются.
- PostgreSQL-проверка из `code/service`:
  `PRODUCT_PROPERTY_DATABASE_TESTS=1 node --experimental-vm-modules --env-file=.env ../node_modules/jest/bin/jest.js property-pagination.integration.spec.ts --runInBand`.
  Тесты используют отдельную схему и колонки с COLLATE C в транзакции с откатом, включая 20 тысяч
  записей и EXPLAIN с проверкой GIN.

Внутренний `GET /health` на `PORT` (default 8080) отражает PostgreSQL и оба
RMQ consumer. Доменные команды и event-контракты при деплое не изменяются.

## Выборка характеристик для витрины

- `catalog.v2.product.getByUuid` принимает необязательный boolean `withEmptyProperties`.
  По умолчанию `true`: полный набор полей шаблона для админки.
- При `false` repository выбирает назначения, для которых существуют строки значений
  (`EXISTS`), отдельно для товара и каждого варианта. Ноль и false являются значениями.
  Определения полей и options загружаются через назначения, пустые поля шаблона не читаются.
- Это read-only режим: шаблон, admin variant reads, mutations и полные outbox-снимки
  не меняются. Никакой фильтрации свойств в Client gateway и frontend.
- PostgreSQL-проверка: `PRODUCT_SNAPSHOT_DATABASE_TESTS=1 yarn test --runInBand product-snapshot.integration.spec.ts`.


## Данные отображения в Store

Product владеет каталогом; Store строит достаточный для автономного чтения витрины
снимок из product.created/updated schemaVersion=4. Client storefront не запрашивает
Product при чтении списка/карточки. Бренд публикует собственные brand.created/updated
через BrandOutboxService в транзакции изменения бренда. Store применяет их к отдельной
brand_snapshot, связанной с product_snapshot внешним ключом по brandCode; версии
товаров при переименовании бренда не меняются. Изменения единицы измерения вызывают
ProductOutboxService.touchByUnit в той же транзакции. Property/ProductType обновляют
затронутые товары существующим outbox. Отдельные File-события не возвращаются.
