import { expect, test } from 'vitest'
import { linkTelefone } from './telefone'

test('fixo de 10 dígitos', () => expect(linkTelefone('1133334444')).toEqual({ digitos: '1133334444', texto: '(11) 3333-4444', tel: 'tel:+551133334444', whatsapp: 'https://wa.me/551133334444' }))
test('celular de 11 dígitos com máscara e 55', () => expect(linkTelefone('+55 (11) 98888-7777')?.tel).toBe('tel:+5511988887777'))
test('telefone inválido devolve null', () => { for (const x of ['', '123', '119888877771234', 'abc']) expect(linkTelefone(x)).toBeNull() })
