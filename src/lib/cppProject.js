/**
 * Starter files and file rules for C++ projects.
 * @module lib/cppProject
 */
export const CPP_FILE_RE = /\.(cpp|cc|cxx|h|hpp|txt)$/i;
export const CPP_FILE_ERROR =
  'C++ projects accept .cpp, .cc, .cxx, .h, .hpp and .txt files.';

export const DEFAULT_CPP_FILES = [
  {
    name: 'main.cpp',
    content: `#include <cmath>
#include <clovercode/canvas>

struct Ball {
    double x, y, vx, vy;
    unsigned color;
};

const double r = 30;
Ball balls[] = {
    {80, 60, 2, 0, clover::color::red},
    {200, 120, -3, 0, clover::color::green},
    {320, 40, 1, 0, clover::color::blue},
    {140, 220, 3, 0, clover::color::yellow},
};

// Pushes two overlapping balls apart and swaps their speed along the hit.
void collide(Ball& a, Ball& b) {
    double dx = b.x - a.x, dy = b.y - a.y;
    double distance = std::hypot(dx, dy);
    if (distance >= 2 * r || distance == 0) return;
    dx /= distance;
    dy /= distance;
    const double overlap = (2 * r - distance) / 2;
    a.x -= dx * overlap;
    a.y -= dy * overlap;
    b.x += dx * overlap;
    b.y += dy * overlap;
    const double speed = (a.vx - b.vx) * dx + (a.vy - b.vy) * dy;
    if (speed <= 0) return;
    a.vx -= speed * dx;
    a.vy -= speed * dy;
    b.vx += speed * dx;
    b.vy += speed * dy;
}

void frame() {
    for (Ball& b : balls) {
        b.vy += 0.4;  // gravity
        b.x += b.vx;
        b.y += b.vy;
    }
    for (Ball& a : balls)
        for (Ball& b : balls)
            if (&a < &b) collide(a, b);

    clover::clear(0x10231a);
    for (Ball& b : balls) {
        // Bounce off the walls and floor.
        if (b.x < r) b.x = r, b.vx = std::fabs(b.vx);
        if (b.x > clover::width - r) b.x = clover::width - r, b.vx = -std::fabs(b.vx);
        if (b.y > clover::height - r) b.y = clover::height - r, b.vy = -std::fabs(b.vy) * 0.9;
        clover::circle(b.x, b.y, r, b.color);
    }
}

int main() {
    clover::animate(frame);
}
`,
  },
];

/**
 * The thumbnail of a program that hasn't drawn anything shows the code.
 * @param {Object[]} files `{ name, content }`
 * @param {string} entry
 * @returns {string} PNG data URL.
 */
export function cppThumbnail(files, entry) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 400;
  const context = canvas.getContext('2d');
  context.fillStyle = '#10231a';
  context.fillRect(0, 0, 400, 400);
  context.fillStyle = '#d7f5e1';
  context.font = '16px monospace';
  const source = files.find((file) => file.name === entry)?.content ?? '';
  source
    .split('\n')
    .slice(0, 18)
    .forEach((line, row) => context.fillText(line, 16, 32 + row * 20));
  return canvas.toDataURL('image/png');
}
