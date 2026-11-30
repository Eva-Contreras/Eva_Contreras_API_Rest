import assert from 'node:assert/strict';
import test from 'node:test';
import { generarOpenapi } from '../scripts/generarOpenapi.js';

test('la especificación OpenAPI incluye las rutas de películas', () => {
    const especificacion = generarOpenapi();

    assert.ok(especificacion.paths['/peliculas/'].get);
    assert.ok(especificacion.paths['/peliculas/'].post);
    assert.ok(especificacion.paths['/peliculas/{id}'].get);
    assert.ok(especificacion.paths['/peliculas/{id}'].put);
    assert.ok(especificacion.paths['/peliculas/{id}'].delete);
    const subida = especificacion.paths['/subir'].post;
    assert.ok(subida.requestBody.content['multipart/form-data']);
    assert.ok(subida.responses['413']);
    assert.ok(subida.responses['415']);
    for (const operacion of [
        especificacion.paths['/peliculas/'].get,
        especificacion.paths['/peliculas/'].post,
        especificacion.paths['/peliculas/{id}'].get,
        especificacion.paths['/peliculas/{id}'].put,
        especificacion.paths['/peliculas/{id}'].delete,
        subida
    ]) {
        for (const estado of ['401', '500', '503']) {
            assert.ok(operacion.responses[estado], `Falta ${estado}`);
        }
    }
});
