import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { request } from 'chai-http';
import app from '../src/index.js';

let directorio;
let cwdAnterior;

before(async () => {
    directorio = await mkdtemp(path.join(tmpdir(), 'api-subidas-test-'));
    await mkdir(path.join(directorio, 'uploads'));
    cwdAnterior = process.cwd();
    process.chdir(directorio);
});

after(async () => {
    process.chdir(cwdAnterior);
    await rm(directorio, { recursive: true, force: true });
});

const preparar = t => {
    const anterior = process.env.API_KEY;
    process.env.API_KEY = 'clave-de-prueba';
    t.after(() => {
        if (anterior === undefined) delete process.env.API_KEY;
        else process.env.API_KEY = anterior;
    });
    t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 10, 2, 12) });
};

const enviar = (contenido, tipo, nombre = 'archivo.pdf') => request.execute(app)
    .post('/subir')
    .set('x-api-key', 'clave-de-prueba')
    .attach('archivo', contenido, { filename: nombre, contentType: tipo });

test('guarda archivos permitidos con nombres únicos y conserva sus metadatos', async t => {
    preparar(t);
    const pdf = Buffer.from('%PDF-1.7\ncontenido de prueba');
    const primero = await enviar(pdf, 'application/pdf');
    const segundo = await enviar(pdf, 'application/pdf');
    const png = await enviar(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png', 'imagen.png');
    const jpeg = await enviar(Buffer.from([0xff, 0xd8, 0xff, 0xd9]), 'image/jpeg', 'imagen.jpg');
    for (const respuesta of [primero, segundo, png, jpeg]) assert.equal(respuesta.status, 200);
    assert.notEqual(primero.body.nombre, segundo.body.nombre);
    assert.match(primero.body.nombre, /^[a-f0-9-]+\.pdf$/);
    assert.deepEqual(await readFile(path.join(directorio, 'uploads', primero.body.nombre)), pdf);
    const metadata = JSON.parse(await readFile(path.join(directorio, 'metadata.json'), 'utf8'));
    assert.deepEqual(metadata.map(item => item.nombre), [primero.body.nombre, segundo.body.nombre, png.body.nombre, jpeg.body.nombre]);
});

test('rechaza tipos y firmas incorrectas sin guardar archivos', async t => {
    preparar(t);
    const antes = await readdir(path.join(directorio, 'uploads'));
    const tipo = await enviar(Buffer.from('texto'), 'text/plain', 'texto.txt');
    const firma = await enviar(Buffer.from('no es un PDF'), 'application/pdf');
    assert.equal(tipo.status, 415);
    assert.equal(firma.status, 415);
    assert.deepEqual(await readdir(path.join(directorio, 'uploads')), antes);
});

test('acepta exactamente 5 MiB y rechaza archivos mayores', async t => {
    preparar(t);
    const limite = Buffer.alloc(5 * 1024 * 1024);
    limite.write('%PDF-');
    const aceptada = await enviar(limite, 'application/pdf');
    assert.equal(aceptada.status, 200);
    const respuesta = await enviar(Buffer.alloc(5 * 1024 * 1024 + 1), 'application/pdf');
    assert.equal(respuesta.status, 413);
    const masGrande = await enviar(Buffer.alloc(5 * 1024 * 1024 + 2), 'application/pdf');
    assert.equal(masGrande.status, 413);
});

test('exige API key y el campo archivo', async t => {
    preparar(t);
    const sinClave = await request.execute(app).post('/subir');
    assert.equal(sinClave.status, 401);
    const sinArchivo = await request.execute(app).post('/subir').set('x-api-key', 'clave-de-prueba');
    assert.equal(sinArchivo.status, 400);
});
