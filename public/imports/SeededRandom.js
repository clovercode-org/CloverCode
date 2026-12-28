(()=>{
    console.log("importing SeededRandom");

    /**
     * @typedef {[number, number, number, number]} ByteSet
     */

    /**
     * Hash function for seeding the generator.
     * @param {string} str
     * @returns {ByteSet}
     */
    function cyrb128(str) {
        let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
        for (let i = 0, k; i < str.length; i++) {
            k = str.charCodeAt(i);
            h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
            h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
            h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
            h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
        }
        h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
        h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
        h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
        h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
        h1 ^= (h2 ^ h3 ^ h4); h2 ^= h1; h3 ^= h1; h4 ^= h1;
        return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
    }

    /**
     * Returns a generator function. The generator automatically increments the seed and always
     * returns a number between 0 and 1. sfc32 (like all random number generators) only uses 1
     * number for the seed, but we're using 4 here because sfc32 uses a 128-bit seed and JS uses
     * 32-bit numbers.
     * @param {ByteSet} seed 
     * @returns {() => number}
     */
    function sfc32(seed) {
        var a = seed[0], b = seed[1], c = seed[2], d = seed[3];
        
        // yo dawg i herd you like functions, so i put a function in your function so you can
        // function while you function
        return () => {
            a |= 0; b |= 0; c |= 0; d |= 0;
            const t = (a + b | 0) + d | 0;
            d = d + 1 | 0;
            a = b ^ b >>> 9;
            b = c + (c << 3) | 0;
            c = (c << 21 | c >>> 11);
            c = c + t | 0;
            return (t >>> 0) / 4294967296;
        };
    }

    /**
     * A seedable pseudorandom number generator using the sfc32 (Simple Fast Counter) PRNG.
     */
    class SeededRandom {
        /**
         * The seed the generator was initialized with.
         * @public
         * @readonly
         * @type {number | string}
         */
        get seed() {
            return this._seed;
        }

        /**
         * @param {number | string} seed A seed to initialize the generator with. The same seed will
         *      always produce the same sequence of values. Defaults to a random seed.
         */
        constructor(seed = Math.random()) {
            /**
             * @private
             * @type {number | string}
             */
            this._seed = seed;

            // most small numbers aren't the best seeds, so i'm going the easy route and just
            // converting everything to a string because i know the hash function creates good seeds
            /**
             * The core generator function.
             * @private
             * @type {() => number}
             */
            this.gen = sfc32(cyrb128(seed.toString()));

            // similiar seeds will sometimes produce the same first few values
            for (let i = 0; i < 20; ++i) {
                this.gen();
            }
        }

        /**
         * Returns a random floating-point number between 0 (inclusive) and 1 (exclusive);
         * @overload
         * @public
         * @returns {number}
         */
        /**
         * Returns a random floating-point number between 0 (inclusive) and `max` (exclusive);
         * @overload
         * @public
         * @param {number} max
         * @returns {number}
         */
        /**
         * Returns a random floating-point number between `min` (inclusive) and `max` (exclusive);
         * @overload
         * @public
         * @param {number} min
         * @param {number} max
         * @returns {number}
         */
        float(min, max) {
            if (min === undefined) {
                return this.gen();
            }
            if (max === undefined) {
                return this.gen() * min;
            }
            return min + this.gen() * (max - min);
        }

        /**
         * Returns a random integer between 0 (inclusive) and `max` (exclusive).
         * @overload
         * @public
         * @param {number} max
         * @returns {number}
         */
        /**
         * Returns a random integer between `min` (inclusive) and `max` (exclusive).
         * @overload
         * @public
         * @param {number} min
         * @param {number} max
         * @returns {number}
         */
        int(min, max) {
            return this.float(min, max);
        }

        /**
         * Returns a random boolean (true or false).
         * @public
         * @param {number} [bias=0.5] An optional value between 0 and 1 that makes one result more
         *      likely. A value of 0 always returns false and a value of 1 always returns true.
         *      Defaults to 0.5, which makes both results equally likely.
         * @returns {boolean}
         */
        bool(bias = 0.5) {
            return this.gen() < bias;
        }

        /**
         * Returns a shallow copy of an array with its elements in a random order.
         * @public
         * @template {T}
         * @param {T[]} array 
         * @returns {T[]}
         */
        shuffle(array) {
            if (array.length === 0) {
                return [];
            }

            const shuffled = array.slice();
            for (let i = shuffled.length - 1; i > 0; --i) {
                let j = this.int(i + 1);
                [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
            }

            return shuffled;
        }

        /**
         * Returns a random element in an array, or null if the array is empty.
         * @public
         * @template {T}
         * @param {T[]} array 
         * @returns {T?}
         */
        choose(array) {
            return array.length > 0 ? array[this.int(array.length)] : null;
        }
    }

    window.SeededRandom = SeededRandom;
})();