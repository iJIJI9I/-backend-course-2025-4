const http = require('http');
const fs = require('fs/promises');
const path = require('path');
const { program } = require('commander');
const { XMLBuilder } = require('fast-xml-parser');

// 1. Парсинг аргументів командного рядка
program
    .requiredOption('-i, --input <path>', 'Path to the input JSON file')
    .requiredOption('-h, --host <host>', 'Server host')
    .requiredOption('-p, --port <port>', 'Server port');

program.parse(process.argv);
const options = program.opts();

const inputFile = path.resolve(options.input);
const HOST = options.host;
const PORT = parseInt(options.port, 10);

// Створення XML білдера
const builder = new XMLBuilder({
    format: true,
});

// 2. Створення HTTP-сервера
const server = http.createServer(async (req, res) => {
    try {
        // Парсинг URL та query параметрів
        const url = new URL(req.url, `http://${HOST}:${PORT}`);
        const furnished = url.searchParams.get('furnished');
        const maxPrice = url.searchParams.get('max_price');

        // Читання файлу
        const data = await fs.readFile(inputFile, 'utf-8');
        // Обробка JSON Lines формату (кожен рядок - окремий JSON об'єкт)
        const houses = data.trim().split('\n').map(line => JSON.parse(line));

        // 3. Фільтрація даних
        let filteredHouses = houses;

        if (furnished === 'true') {
            filteredHouses = filteredHouses.filter(h => h.furnishingstatus === 'furnished');
        }

        if (maxPrice) {
            const priceLimit = parseInt(maxPrice, 10);
            if (!isNaN(priceLimit)) {
                filteredHouses = filteredHouses.filter(h => parseInt(h.price, 10) < priceLimit);
            }
        }

        // Готуємо масив об'єктів для XML
        const housesArray = filteredHouses.map(house => ({
            price: house.price,
            area: house.area,
            furnishingstatus: house.furnishingstatus,
        }));

        // Створюємо головний об'єкт, який стане єдиним кореневим елементом <houses>
        const rootObject = {
            houses: {
                house: housesArray
            }
        };

        // 4. Формування XML відповіді
        const xmlData = builder.build(rootObject);

        res.writeHead(200, { 'Content-Type': 'application/xml' });
        res.end(xmlData);

    } catch (error) {
        console.error('Error processing request:', error);
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('Internal Server Error');
    }
});

// 5. Запуск сервера та перевірка файлу
async function startServer() {
    try {
        await fs.access(inputFile);
        server.listen(PORT, HOST, () => {
            console.log(`Server is running at http://${HOST}:${PORT}`);
            console.log(`Reading data from: ${inputFile}`);
        });
    } catch (error) {
        if (error.code === 'ENOENT') {
            console.error('Error: Cannot find input file');
            process.exit(1); // Вихід з процесу, якщо файл не знайдено
        } else {
            console.error('An unexpected error occurred:', error);
            process.exit(1);
        }
    }
}

startServer();