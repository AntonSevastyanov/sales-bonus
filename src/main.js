/**
 * Функция для расчета выручки
 * @param purchase запись о покупке
 * @param _product карточка товара
 * @returns {number}
 */
function calculateSimpleRevenue(purchase, _product) {
    // Достаём из позиции чека скидку (в процентах), цену продажи и количество
    const { discount, sale_price, quantity } = purchase;
    // Коэффициент, который остаётся от цены после скидки: скидка 10% -> 0.9
    const discountRatio = 1 - (discount / 100);

    // Выручка = цена × количество × доля цены, оставшаяся после скидки
    return sale_price * quantity * discountRatio;
}

/**
 * Функция для расчета бонусов
 * @param index порядковый номер в отсортированном массиве
 * @param total общее число продавцов
 * @param seller карточка продавца
 * @returns {number}
 */
function calculateBonusByProfit(index, total, seller) {
    // Бонус считается как процент от прибыли продавца
    const { profit } = seller;

    // Индексы начинаются с 0: index 0 — первое место в рейтинге
    if (index === 0) {
        return profit * 0.15;
    } else if (index === 1 || index === 2) {
        return profit * 0.10;
    } else if (index === total - 1) {
        // Последнее место в рейтинге остаётся без бонуса
        return 0;
    } else {
        return profit * 0.05;
    }
}

/**
 * Функция для анализа данных продаж
 * @param data
 * @param options
 * @returns {{revenue, top_products, bonus, name, sales_count, profit, seller_id}[]}
 */
function analyzeSalesData(data, options) {
    // Проверка входных данных: все коллекции должны быть непустыми массивами
    if (!data
        || !Array.isArray(data.sellers)
        || !Array.isArray(data.products)
        || !Array.isArray(data.purchase_records)
        || data.sellers.length === 0
        || data.products.length === 0
        || data.purchase_records.length === 0
    ) {
        throw new Error('Некорректные входные данные');
    }

    // Проверка, что опции переданы, иначе деструктуризация ниже упадёт
    if (!options || typeof options !== 'object') {
        throw new Error('Не переданы опции');
    }

    // Функции расчёта приходят снаружи, чтобы методику можно было менять без правки этой функции
    const { calculateRevenue, calculateBonus } = options;

    // Проверка наличия опций: без функций расчёта анализ невозможен
    if (typeof calculateRevenue !== 'function'
        || typeof calculateBonus !== 'function'
    ) {
        throw new Error('Не переданы функции для расчётов');
    }

    // Промежуточная статистика: по одной «карточке» на каждого продавца
    const sellerStats = data.sellers.map(seller => ({
        id: seller.id,
        name: `${seller.first_name} ${seller.last_name}`,
        revenue: 0,
        profit: 0,
        sales_count: 0,
        products_sold: {} // { [sku]: количество проданных штук }
    }));

    // Индексы для быстрого доступа по ключу вместо поиска по массиву
    const sellerIndex = Object.fromEntries(sellerStats.map(seller => [seller.id, seller]));
    const productIndex = Object.fromEntries(data.products.map(product => [product.sku, product]));

    // Перебираем все чеки и накапливаем статистику продавцов
    data.purchase_records.forEach(record => {
        const seller = sellerIndex[record.seller_id];
        // Один чек — одна продажа; выручку берём из итоговой суммы чека со скидками
        seller.sales_count += 1;
        seller.revenue += record.total_amount;

        // В чеке нет себестоимости, поэтому прибыль считаем по каждой позиции отдельно
        record.items.forEach(item => {
            const product = productIndex[item.sku];
            // Себестоимость: сколько магазин заплатил за проданные единицы товара
            const cost = product.purchase_price * item.quantity;
            const revenue = calculateRevenue(item, product);
            seller.profit += revenue - cost;

            // Если товар встречается у продавца впервые, заводим для него счётчик
            if (!seller.products_sold[item.sku]) {
                seller.products_sold[item.sku] = 0;
            }
            seller.products_sold[item.sku] += item.quantity;
        });
    });

    // Сортировка продавцов по убыванию прибыли: лучший получает индекс 0
    sellerStats.sort((first, second) => second.profit - first.profit);

    // Назначение премий на основе ранжирования и формирование топ-10 товаров
    sellerStats.forEach((seller, index) => {
        seller.bonus = calculateBonus(index, sellerStats.length, seller);
        seller.top_products = Object.entries(seller.products_sold) // [[sku, quantity], ...]
            .map(([sku, quantity]) => ({ sku, quantity })) // [{ sku, quantity }, ...]
            .sort((first, second) => second.quantity - first.quantity)
            .slice(0, 10);
    });

    // Итоговый отчёт: только нужные поля, денежные значения округлены до копеек
    return sellerStats.map(seller => ({
        seller_id: seller.id,
        name: seller.name,
        revenue: +seller.revenue.toFixed(2),
        profit: +seller.profit.toFixed(2),
        sales_count: seller.sales_count,
        top_products: seller.top_products,
        bonus: +seller.bonus.toFixed(2)
    }));
}
