class QueueNode {
  constructor(value) {
    this.value = value;
    this.next = null;
  }
}

/**
 * First-in-first-out (FIFO) queue implemented as a singly linked list.
 * All core operations (enqueue, dequeue, peek, size) run in O(1) time.
 */
export class WaitlistQueue {
  #head = null;
  #tail = null;
  #size = 0;

  /**
   * Adds an entry to the back of the queue in O(1) time.
   * @template T
   * @param {T} entry
   * @returns {number} Updated queue size.
   */
  enqueue(entry) {
    const node = new QueueNode(entry);
    if (this.#tail === null) {
      this.#head = node;
      this.#tail = node;
    } else {
      this.#tail.next = node;
      this.#tail = node;
    }
    this.#size += 1;
    return this.#size;
  }

  /**
   * Removes and returns the oldest entry at the front of the queue in O(1) time.
   * Returns undefined when the queue is empty.
   * @returns {unknown}
   */
  dequeue() {
    if (this.#head === null) {
      return undefined;
    }

    const removed = this.#head;
    this.#head = removed.next;
    removed.next = null;
    this.#size -= 1;

    if (this.#head === null) {
      this.#tail = null;
    }

    return removed.value;
  }

  /**
   * Returns the oldest entry without removing it in O(1) time.
   * @returns {unknown}
   */
  peek() {
    return this.#head === null ? undefined : this.#head.value;
  }

  /**
   * Current number of entries in the queue in O(1) time.
   * @returns {number}
   */
  get size() {
    return this.#size;
  }

  /**
   * @returns {boolean}
   */
  isEmpty() {
    return this.#size === 0;
  }
}
