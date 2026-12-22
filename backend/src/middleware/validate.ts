import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';
import { AppError } from '../utils/errors';

export function validate(schema: ZodSchema) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse({
      body: req.body,
      query: req.query,
      params: req.params,
    });

    if (!result.success) {
      const details = result.error.errors
        .map((e) => `${e.path.slice(1).join('.') || e.path.join('.')}: ${e.message}`)
        .join('; ');
      next(new AppError(`Validation error: ${details}`, 400, 'VALIDATION_ERROR'));
      return;
    }

    next();
  };
}
