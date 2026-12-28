import { createClient } from '@libsql/client';
import fs from 'fs';

const dbs = [
  {
    name: 'SG1 (Slot 1)',
    url: 'libsql://wgen-sgg-wgen.aws-ap-southeast-1.turso.io',
    token: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJhIjoicnciLCJnaWQiOiI4YTIxMzg5ZC00NzQ0LTQ5M2YtYThkMi05M2E2OWQ1MWEyYzIiLCJpYXQiOjE3OTczOTIxODgsImtpZCI6InhYbEJKdXdVYXdYSG52TWdnSEZGd0pQQTZQcUlMdTY5NERXMzVreTFmbU0iLCJyaWQiOiJjZmFjZDUwMS0zNTNlLTQzYWUtODlmMi1mZmQxMGI4ZTM3YTQifQ.xNVneav7Fug14n7EhFNdUr5GrdqqDrDxMrH0eraZO-H_59UJ0mGGL1ztmlEp4aYLv64zf8O0lqrSN6fqBc6pAQ',
  },
  {
    name: 'SG2 (Slot 2)',
    url: 'libsql://wgen-sgg2-wgenn2.aws-ap-southeast-1.turso.io',
    token: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJhIjoicnciLCJpYXQiOjE3OTczOTU5NTIsImlkIjoiMDFhMjdkMjUtOGYwMS03ZjA4LWI4MjctNTY5YWY5MzIyZDcyIiwia2lkIjoiOS14OXFySU5PS2hCSjNteGQ1ZkMyT1A4VE5neHIwQVpHcEZ4TjRQcVc3WSIsInJpZCI6IjEzZjFiYTMxLTJmNGQtNDZhNi1iYmU3LTk2MjBjY2JiNjA5MSJ9.264t2_4jKWQ-Mf5YpQvFZ9hpnC7GyBCN8u6LoiwbBeRFzzGg_9YXwr74ZgL2eAZccqqgAulP6grAdT-aY5VDDA',
  },
  {
    name: 'JP1 (Slot 1)',
    url: 'libsql://wgen-jp-wgenjp.aws-ap-northeast-1.turso.io',
    token: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJhIjoicnciLCJnaWQiOiIzZTRjZDhjMy1mMTUxLTQ2MjMtYmNlYy02ZGRkMDdkMjc0NmEiLCJpYXQiOjE3OTczOTIyNjUsImtpZCI6IlY4ejhJRGM1MU9OdFJyZzl0czZOSkdfQllsYmlKdDJSYXdOenRPTXZ5OHMiLCJyaWQiOiI2YjRkOWRmNy01ZGVlLTQ2NGMtYTE3OS1hM2IzYWMzN2YzMDkifQ.0InT0O6bsubZpcy61hB7tCvz8Thf-reMctTh2OEv4FhP3GbWMhosjIJSP60CdN2rK9xb0zEOKhQmjuX9MIptBw',
  },
  {
    name: 'JP2 (Slot 2)',
    url: 'libsql://wgen-jp2-wgen2.aws-ap-northeast-1.turso.io',
    token: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJhIjoicnciLCJpYXQiOjE3OTczOTU3ODAsImlkIjoiMDFhMjdkMjItZDEwMS03OWU2LTk1NTktOWI1ZGQ1MTVhZTEwIiwia2lkIjoiMkJGdFdNRHkzM2hNS2ZVUDZIcFJPbERVSUhNRUtFMVQ3VVA2Sm1iaXcxYyIsInJpZCI6ImUzMzJmOWVjLTJhNDktNDI3Yi1iYjQ4LWI0NTFjN2JmMzRhZiJ9.T0DsntTspNimzjl75x27xteXsXcWiUxO6LE--q2MCkc5X0ik6zAfeEbWFUT8BsDCl0ubCJoxKZpflX3_bA2sCw',
  },
];

const hasil = {};

for (const db of dbs) {
  hasil[db.name] = {};
  try {
    const client = createClient({ url: db.url, authToken: db.token });
    const tables = await client.execute(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    );
    for (const row of tables.rows) {
      const data = await client.execute(`SELECT * FROM "${row.name}"`);
      hasil[db.name][row.name] = data.rows;
    }
    console.log(`✓ ${db.name} selesai`);
  } catch (err) {
    hasil[db.name] = { error: err.message };
    console.log(`✗ ${db.name} error: ${err.message}`);
  }
}

fs.writeFileSync('dump-turso.json', JSON.stringify(hasil, null, 2));
console.log('\nSemua isi database disimpan ke dump-turso.json');