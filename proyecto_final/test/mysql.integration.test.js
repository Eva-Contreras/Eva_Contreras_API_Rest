import assert from 'node:assert/strict';
import test from 'node:test';
import mysql from 'mysql2/promise';
import { request } from 'chai-http';
import app from '../src/index.js';
import conexion from '../src/database/conexion.js';

test('CRUD y filtros con MySQL real', { skip: process.env.TEST_MYSQL !== '1' }, async t => {
    for (const nombre of ['TEST_DB_HOST', 'TEST_DB_USER', 'TEST_DB_NAME']) {
        assert.ok(process.env[nombre], `Configura ${nombre} para la prueba de integración`);
    }
    const real = await mysql.createConnection({
        host: process.env.TEST_DB_HOST,
        port: process.env.TEST_DB_PORT || 3306,
        user: process.env.TEST_DB_USER,
        password: process.env.TEST_DB_PASSWORD,
        database: process.env.TEST_DB_NAME
    });
    t.after(() => real.end());
    await real.execute(`CREATE TEMPORARY TABLE peliculas (
        id INT AUTO_INCREMENT PRIMARY KEY,
        titulo VARCHAR(255) NOT NULL,
        director VARCHAR(150) NOT NULL,
        anio INT NOT NULL
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    t.mock.method(conexion, 'execute', real.execute.bind(real));
    const claveAnterior = process.env.API_KEY;
    process.env.API_KEY = 'clave-de-integracion';
    t.after(() => {
        if (claveAnterior === undefined) delete process.env.API_KEY;
        else process.env.API_KEY = claveAnterior;
    });
    t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 10, 2, 12) });
    const clave = 'clave-de-integracion';
    const nueva = { titulo: 'Arrival', director: 'Denis Villeneuve', anio: 2016 };
    const creada = await request.execute(app).post('/peliculas').set('x-api-key', clave).send(nueva);
    assert.equal(creada.status, 201);
    const id = creada.body.id;
    const lista = await request.execute(app).get('/peliculas?titulo=rriv&anio=2016').set('x-api-key', clave);
    assert.equal(lista.status, 200);
    assert.equal(lista.body[0].id, id);
    const cambio = { ...nueva, titulo: 'Dune', anio: 2021 };
    const actualizada = await request.execute(app).put(`/peliculas/${id}`).set('x-api-key', clave).send(cambio);
    assert.equal(actualizada.status, 200);
    const consulta = await request.execute(app).get(`/peliculas/${id}`).set('x-api-key', clave);
    assert.equal(consulta.body.titulo, 'Dune');
    const eliminada = await request.execute(app).delete(`/peliculas/${id}`).set('x-api-key', clave);
    assert.equal(eliminada.status, 204);
    const ausente = await request.execute(app).get(`/peliculas/${id}`).set('x-api-key', clave);
    assert.equal(ausente.status, 404);
});
