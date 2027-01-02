/**
 * The clover drawing library for Ruby.
 * Lists drawing commands and sends them to the page, which draws them with
 * drawFrame from cppGraphics
 *
 * @module lib/rubyGraphics
 */

export const CLOVER_SOURCE = `
require "js"
require "json"

module Clover
    @commands = []

    def self.add(*command, color)
        @commands << [*command, number(color)] if @commands.size < 10_000
    end

    def self.number(color)
        hex = color.to_s.delete_prefix("#")
        hex = hex.chars.map { |c| c * 2 }.join if hex.size == 3

        raise ArgumentError, "Use a color like #ffb347, not #{color}" unless hex.match?(/\\A\\h{6}\\z/)

        hex.to_i(16)
    end

    def self.flush
        JS.global.sendFrame(JSON.generate(@commands)) unless @commands.empty?
        @commands.clear
    end

    def self.animate(block)
        @block = block
    end

    def self.animating? = !@block.nil?

    def self.tick
        @block.call()
    rescue SystemExit
        @block = nil
    ensure
        flush
    end


    def self.image(*command)
        @commands << ["image", *command] if @commands.size < 10_000
    end

    def self.media(action, name = "", volume = 0, loop = false)
        JS.global.sendMedia(JSON.generate({ action:, name:, volume:, loop: }))
    end

    # Applies a change to everything drawn in the block, then undoes it.
    def self.wrap(*command)
        return yield if @commands.size >= 10_000

        @commands << ["save"] << command
        begin
            yield
        ensure
            @commands << ["restore"]
        end
    end
end

def mouse_x = JS.global[:mouse][:x].to_f
def mouse_y = JS.global[:mouse][:y].to_f
def mouse_down? = JS.global[:mouse][:down] == JS::True

def key_down?(key) = JS.global.keyDown(key) == JS::True

def clear(color = "#000000") = Clover.add("clear", color)

def animate(&block) = Clover.animate(block)

def circle(x, y, radius, color = "#ffffff")
    Clover.add("circle", x, y, radius, color)
end

def rect(x, y, w, h, color = "#ffffff")
    Clover.add("rect", x, y, w, h, color)
end

def line(x1, y1, x2, y2, color = "#ffffff", width = 1)
    Clover.add("line", x1, y1, x2, y2, width, color)
end

def text(string, x, y, color = "#ffffff", size = 24)
    Clover.add("text", x, y, string, size, color)
end

def triangle(x1, y1, x2, y2, x3, y3, color = "#ffffff")
    Clover.add("triangle", x1, y1, x2, y2, x3, y3, color)
end

def ellipse(x, y, rx, ry, color = "#ffffff")
    Clover.add("ellipse", x, y, rx, ry, color)
end

def arc(x, y, radius, start, stop, color = "#ffffff", width = 1)
    Clover.add("arc", x, y, radius, start, stop, width, color)
end

def rotate(angle, x, y, &block) = Clover.wrap("rotate", angle, x, y, &block)
def opacity(amount, &block) = Clover.wrap("opacity", amount, &block)

def image(name, x, y, w, h) = Clover.image(name, x, y, w, h)

def play_sound(name, volume = 1) = Clover.media(0, name, volume)
def play_music(name, volume = 0.4, loop = true) = Clover.media(1, name, volume, loop)
def pause_music = Clover.media(2)
def stop_music = Clover.media(3)

def key_pressed?(key) = JS.global.keyPressed(key) == JS::True

`;
