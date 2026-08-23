# KAN

Edición digital de KAN, el juego de estrategia de [Diego Colombres / MoroArte](https://www.moroarte.com/kan/).

El desafío principal es contra **Gengis**. También se puede jugar de a dos en el mismo dispositivo.

## Jugar

Abrí `index.html` en un navegador moderno, o serví la carpeta:

```
npm start
```

## Reglamento breve

- Tablero hexagonal de 37 casillas. 11 fichas por bando.
- Empiezan las blancas. El primer movimiento de cada uno es el Qudak.
- Cada turno: agregar, mover o quitar una ficha.
- Las aristas adyacentes deben coincidir en color.
- Invadir por dos lados devuelve la ficha a la reserva.
- Se gana eliminando el Qudak rival, armando la Flor del Gran Kan, o ubicando las 11 fichas sin que la última toque al adversario.

## Desarrollo

```
npm test
```

Motor de reglas en `js/engine/`. IA de Gengis en `js/ai/`. Interfaz en `js/ui/`.
