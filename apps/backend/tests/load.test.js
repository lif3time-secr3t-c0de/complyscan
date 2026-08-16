const http = require('http');

const API_URL = 'http://localhost:3001';
const CONCURRENT_REQUESTS = 10;
const TEST_URL = 'https://example.com';

async function postScan(url) {
    return new Promise((resolve, reject) => {
        const data = JSON.stringify({ url });
        const options = {
            hostname: 'localhost',
            port: 3001,
            path: '/scan',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': data.length
            }
        };

        const req = http.request(options, (res) => {
            let resData = '';
            res.on('data', chunk => resData += chunk);
            res.on('end', () => {
                if (res.statusCode >= 400) reject(new Error(resData));
                else resolve(JSON.parse(resData));
            });
        });

        req.on('error', reject);
        req.write(data);
        req.end();
    });
}

async function getMetrics() {
    return new Promise((resolve) => {
        http.get(`${API_URL}/queue/metrics`, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve(JSON.parse(data)));
        });
    });
}

async function runLoadTest() {
    console.log(`🚀 Starting Load Test: ${CONCURRENT_REQUESTS} concurrent scans...`);
    const start = Date.now();

    const requests = Array(CONCURRENT_REQUESTS).fill(0).map(() => postScan(TEST_URL));

    try {
        const results = await Promise.all(requests);
        console.log(`✅ All ${results.length} jobs successfully added to BullMQ.`);

        // Wait a bit and check metrics
        setTimeout(async () => {
            const metrics = await getMetrics();
            console.log('\n📊 Queue Metrics Post-Load:');
            console.log(JSON.stringify(metrics, null, 2));

            const duration = (Date.now() - start) / 1000;
            console.log(`\n⏱️ Total Test Duration: ${duration}s`);
            console.log('🎯 LOAD TEST PASSED');
        }, 5000);

    } catch (e) {
        console.error('❌ Load Test Failed:', e.message);
    }
}

runLoadTest();
