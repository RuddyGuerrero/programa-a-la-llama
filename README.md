# Programa a la llama

Juego de programación por niveles creado para la última clase del curso de **Navarra Code & Game 2026**.

Cada jugador escribe código para guiar a la llama azul por el campo: recoger chocolates, esquivar coches, saltar arbustos y meter el balón en la portería, sin pasarse del número máximo de instrucciones de cada nivel.

**Jugar:** https://ruddyguerrero.github.io/programa-a-la-llama/

## Comandos

| Comando | Qué hace |
|---|---|
| `avanza(n)` | Camina `n` casillas hacia donde mira (sin número, 1) |
| `gira_izq()` / `gira_der()` | Gira sin moverse |
| `coge()` | Recoge el chocolate de su casilla |
| `espera(n)` | Se queda quieta `n` turnos |
| `salta()` | Avanza 2 casillas por encima de lo que haya en medio |
| `repite(n) { ... }` | Repite `n` veces el bloque |
| `funcion F() { ... }` | Define un comando nuevo que se usa con `F()` |

Cada comando cuenta como 1 instrucción; un `repite` cuenta 1 más lo que tiene dentro. Los coches avanzan una casilla por turno.

## Niveles

1. Primeros pasos · 2. Curvas · 3. La escalera · 4. Hora punta · 5. Salto de arbustos · 6. ¡Gol! · 7. Serpiente · 8. Jefe final · 9. La vuelta al campo · 10. Bucles dentro de bucles · 11. La fábrica de chocolate · 12. Paso de cebra · 13. Saque de esquina · 14. La gran vuelta

## Zona del profe

`admin.html` muestra las soluciones, permite cargarlas en el juego y reiniciar el progreso del navegador. Las soluciones van cifradas en `admin-data.js` (AES-256-GCM, clave derivada de la contraseña con PBKDF2-SHA256), así que sin la contraseña no se pueden leer.

Para cambiar la contraseña o las soluciones:

```
ADMIN_PASSWORD='nueva-contraseña' node tools/build-admin.js ruta/a/soluciones.md
```

El archivo de soluciones en claro y la contraseña no se suben al repositorio.

## Estructura

- `index.html`: página y estilos
- `engine.js`: intérprete del lenguaje, reglas y niveles (sin DOM)
- `app.js`: interfaz, animación y puntos de cada jugador
- `admin.html` / `admin-data.js`: zona del profe y datos cifrados
- `tools/build-admin.js`: genera `admin-data.js`
- `spr/`: sprites sacados del cartel del evento

Es una web estática: basta con abrir `index.html` en el navegador.
