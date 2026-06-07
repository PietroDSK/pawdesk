export class PetMovement {
  private direction = 1;
  private speed = 0.5;

  update(x: number, minX: number, maxX: number): number {
    let next = x + this.speed * this.direction;

    if (next <= minX || next >= maxX) {
      this.direction *= -1;
      next = Math.max(minX, Math.min(maxX, next));
    }

    return next;
  }

  facing(): 1 | -1 {
    return this.direction as 1 | -1;
  }
}
