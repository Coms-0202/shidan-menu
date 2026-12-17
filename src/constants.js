export const APP_ID = 'shidan';
export const APP_NAME = '食单';
export const APP_VERSION = '1.0.0';

export const CATEGORIES = ['荤菜', '素菜', '汤羹', '主食', '凉菜', '其他'];
export const DIFFICULTIES = ['简单', '适中', '进阶'];
export const ALLOWED_COUNTS = [1, 2, 3, 4, 5];
export const ALLOWED_AVOID_DAYS = [0, 3, 7];

export const TIME_ZONE = 'Asia/Shanghai';

/** 带 HTTP 状态码与稳定错误码的业务异常，供 /api 响应和测试复用。 */
export class AppError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
