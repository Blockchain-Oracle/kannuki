/**
 * The message registry used to encode transactions: QoreChain's own registry plus the ERC-20 module's
 * `MsgConvertERC20`, which the SDK doesn't ship (cosmos/evm v0.6.3 proto/cosmos/evm/erc20/v1/tx.proto).
 */
import { qorechainRegistry } from '@qorechain/sdk'
import { BinaryReader, BinaryWriter } from 'cosmjs-types/binary'

export const MSG_CONVERT_ERC20 = '/cosmos.evm.erc20.v1.MsgConvertERC20'

/** Move an owner-external ERC-20 balance from the EVM side to the main (bank) side of the same account. */
export interface MsgConvertERC20 {
  /** The ERC-20 contract, 0x. */
  contractAddress: string
  /** Base units, as a decimal string. */
  amount: string
  /** Who receives the bank coin: the account's own qor1 address. */
  receiver: string
  /** The account's own address (qor1 on QoreChain). */
  sender: string
}

export const MsgConvertERC20Type = {
  encode(m: MsgConvertERC20, writer: BinaryWriter = BinaryWriter.create()): BinaryWriter {
    if (m.contractAddress) writer.uint32(10).string(m.contractAddress)
    if (m.amount) writer.uint32(18).string(m.amount)
    if (m.receiver) writer.uint32(26).string(m.receiver)
    if (m.sender) writer.uint32(34).string(m.sender)
    return writer
  },
  decode(input: BinaryReader | Uint8Array, length?: number): MsgConvertERC20 {
    const reader = input instanceof BinaryReader ? input : new BinaryReader(input)
    const end = length === undefined ? reader.len : reader.pos + length
    const m: MsgConvertERC20 = { contractAddress: '', amount: '', receiver: '', sender: '' }
    while (reader.pos < end) {
      const tag = reader.uint32()
      switch (tag >>> 3) {
        case 1:
          m.contractAddress = reader.string()
          break
        case 2:
          m.amount = reader.string()
          break
        case 3:
          m.receiver = reader.string()
          break
        case 4:
          m.sender = reader.string()
          break
        default:
          reader.skipType(tag & 7)
      }
    }
    return m
  },
  fromPartial(o: Partial<MsgConvertERC20>): MsgConvertERC20 {
    return {
      contractAddress: o.contractAddress ?? '',
      amount: o.amount ?? '',
      receiver: o.receiver ?? '',
      sender: o.sender ?? '',
    }
  },
}

let cached: ReturnType<typeof qorechainRegistry> | null = null

export function registry(): ReturnType<typeof qorechainRegistry> {
  if (!cached) {
    // biome-ignore lint/suspicious/noExplicitAny: cosmjs GeneratedType is structural; this type matches it.
    cached = qorechainRegistry([[MSG_CONVERT_ERC20, MsgConvertERC20Type as any]])
  }
  return cached
}
