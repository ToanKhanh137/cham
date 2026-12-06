import Template from '../models/Template.js';
import { PALETTE } from '../game/palette.js';
import { badRequest, notFound } from '../utils/HttpError.js';
import { text, int, objectId } from '../utils/validate.js';

const SIDE = [4, 40];

function toJson(t) {
  return {
    id: String(t._id),
    name: t.name,
    width: t.width,
    height: t.height,
    cells: t.cells.toString('base64'),
  };
}

export async function listTemplates(req, res) {
  const templates = await Template.find().sort({ createdAt: 1 });
  res.json(templates.map(toJson));
}

export async function createTemplate(req, res) {
  const name = text(req.body.name, 'Tên tranh mẫu', { min: 2, max: 30 });
  const width = int(req.body.width, 'Chiều rộng', SIDE);
  const height = int(req.body.height, 'Chiều cao', SIDE);

  if (typeof req.body.cells !== 'string') throw badRequest('Thiếu dữ liệu tranh');
  const cells = Buffer.from(req.body.cells, 'base64');
  if (cells.length !== width * height) throw badRequest('Dữ liệu tranh không khớp kích thước');
  if (cells.some((c) => c >= PALETTE.length)) throw badRequest('Tranh có màu không nằm trong bảng màu');
  // tranh toàn ô trống thì ván Chép tranh thắng ngay lúc bắt đầu
  const colored = cells.filter((c) => c !== 0).length;
  if (colored < 4) throw badRequest('Tranh mẫu cần ít nhất 4 ô có màu');

  const template = await Template.create({ name, width, height, cells, createdBy: req.user.id });
  res.status(201).json(toJson(template));
}

export async function deleteTemplate(req, res) {
  const result = await Template.deleteOne({ _id: objectId(req.params.id) });
  if (result.deletedCount === 0) throw notFound('Không tìm thấy tranh mẫu');
  res.status(204).end();
}
