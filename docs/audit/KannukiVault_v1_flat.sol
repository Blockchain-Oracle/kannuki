// SPDX-License-Identifier: MIT
pragma solidity =0.8.28;

// src/QorePqc.sol

/// @notice QoreChain's post-quantum precompiles (active on testnet `qorechain-diana`, EVM chain id 9800).
interface IQorePqc {
    /// @notice ML-DSA-87 (FIPS 204) verification: 2,592-byte public key, 4,627-byte signature.
    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message)
        external
        view
        returns (bool valid);

    /// @notice The ML-DSA-87 key an account registered on chain, and whether it proved possession of it.
    function pqcKeyStatus(address account)
        external
        view
        returns (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven);
}

/// @title QorePqc
/// @notice Reads an account's registered post-quantum key from the chain's own registry and checks ML-DSA-87
/// signatures against it. Fails closed: a missing precompile (any chain without them, such as mainnet today), an
/// unregistered key, a key whose possession was never proven, or another algorithm all revert.
library QorePqc {
    address internal constant VERIFY = 0x0000000000000000000000000000000000000a01;
    address internal constant KEYS = 0x0000000000000000000000000000000000000a02;
    /// @dev Algorithm id the chain reports for ML-DSA-87 (Dilithium-5).
    uint8 internal constant ML_DSA_87 = 1;

    error PqcUnavailable();
    error KeyNotRegistered(address account);
    error KeyNotProven(address account);
    error UnsupportedAlgorithm(uint8 algorithmId);
    error BadPqcSignature();

    /// @notice The account's registered ML-DSA-87 public key; reverts unless it is registered and proven.
    function provenKey(address account) internal view returns (bytes memory pubkey) {
        (bool ok, bytes memory ret) = KEYS.staticcall(abi.encodeCall(IQorePqc.pqcKeyStatus, (account)));
        if (!ok || ret.length < 128) revert PqcUnavailable();
        (bool registered, uint8 algorithmId, bytes memory key, bool proven) =
            abi.decode(ret, (bool, uint8, bytes, bool));
        if (!registered || key.length == 0) revert KeyNotRegistered(account);
        if (!proven) revert KeyNotProven(account);
        if (algorithmId != ML_DSA_87) revert UnsupportedAlgorithm(algorithmId);
        return key;
    }

    /// @notice Reverts unless `signature` is the account's registered ML-DSA-87 signature over `message`.
    function requireSignature(address account, bytes memory message, bytes calldata signature) internal view {
        bytes memory pubkey = provenKey(account);
        (bool ok, bytes memory ret) =
            VERIFY.staticcall(abi.encodeCall(IQorePqc.pqcVerify, (pubkey, signature, message)));
        if (!ok || ret.length < 32) revert PqcUnavailable();
        if (!abi.decode(ret, (bool))) revert BadPqcSignature();
    }
}

// src/SavingsVault.sol

/// @title SavingsVault
/// @notice One person's savings on QoreChain. Money leaves only with an ML-DSA-87 signature from the owner's
/// registered post-quantum key (read from the chain's key registry on every call, so a rotated key is picked up at
/// once). Small withdrawals, up to a daily limit, are paid at once; anything bigger waits 24 hours, during which the
/// owner can cancel it. A stolen secp256k1 key or seed phrase alone cannot move anything; even a stolen post-quantum
/// key can only queue big withdrawals that the owner cancels before changing that key on chain.
///
/// Anyone may submit a signed request (the owner's own cross-VM call, a relayer): the signature is what authorises
/// it. Every signed message is bound to this chain, this vault, the action, its arguments, a one-use nonce and a
/// deadline.
contract SavingsVault {
    /// @notice How long a withdrawal over the daily limit, or a higher daily limit, waits before it can happen.
    uint256 public constant WAIT = 24 hours;
    /// @dev 1 uqor (the chain's smallest native unit) in wei. Amounts must be whole uqor to cross between the EVM
    /// side and the native side without dust.
    uint256 internal constant UQOR = 1e12;
    /// @notice Domain tag at the start of every message the owner signs for this vault.
    bytes32 public constant DOMAIN = "Kannuki:vault:v1";

    enum Action {
        Withdraw,
        Cancel,
        SetDailyLimit
    }

    struct Pending {
        address to;
        uint64 releaseAt;
        bool open;
        uint256 amount;
    }

    /// @notice The QoreChain account whose registered ML-DSA-87 key controls this vault.
    address public immutable owner;
    /// @notice Increases with every signed action, so each signature works once.
    uint256 public nonce;
    /// @notice How much can leave at once per UTC day without waiting.
    uint256 public dailyLimit;
    /// @notice A higher daily limit waiting to take effect, and when it does (0 = none).
    uint256 public pendingDailyLimit;
    uint256 public pendingDailyLimitAt;
    /// @notice The UTC day (`block.timestamp / 1 days`) `spentToday` counts, and what left at once that day.
    uint256 public spentDay;
    uint256 public spentToday;
    /// @notice Total of withdrawals waiting to be released; it is not available for new withdrawals.
    uint256 public reserved;
    /// @notice Withdrawals waiting for their release time, by id.
    mapping(uint256 id => Pending) public pending;
    uint256 public nextPendingId;

    uint256 private _entered = 1;

    event Deposited(address indexed from, uint256 amount);
    event Withdrawn(address indexed to, uint256 amount, uint256 nonce);
    event WithdrawalQueued(uint256 indexed id, address indexed to, uint256 amount, uint256 releaseAt, uint256 nonce);
    event WithdrawalReleased(uint256 indexed id, address indexed to, uint256 amount);
    event WithdrawalCancelled(uint256 indexed id, uint256 nonce);
    event DailyLimitChanged(uint256 dailyLimit, uint256 nonce);
    event DailyLimitRaiseQueued(uint256 dailyLimit, uint256 takesEffectAt, uint256 nonce);

    error Expired();
    error BadRecipient();
    error BadAmount();
    error InsufficientBalance(uint256 available, uint256 requested);
    error NotPending(uint256 id);
    error NotYet(uint256 releaseAt);
    error TransferFailed();
    error Reentrancy();

    modifier nonReentrant() {
        if (_entered != 1) revert Reentrancy();
        _entered = 2;
        _;
        _entered = 1;
    }

    constructor(address owner_, uint256 dailyLimit_) payable {
        if (owner_ == address(0)) revert BadRecipient();
        owner = owner_;
        dailyLimit = dailyLimit_;
        emit DailyLimitChanged(dailyLimit_, 0);
        if (msg.value > 0) emit Deposited(owner_, msg.value);
    }

    /// @notice Deposits from the EVM side. (Bank sends to this contract's native address raise the balance
    /// without running code, so they emit nothing; the balance is the source of truth.)
    receive() external payable {
        emit Deposited(msg.sender, msg.value);
    }

    // ---------------------------------------------------------------- reads

    /// @notice The balance not held back for queued withdrawals.
    function available() public view returns (uint256) {
        return address(this).balance - reserved;
    }

    /// @notice The daily limit in force now (a queued raise counts once its time has come).
    function currentDailyLimit() public view returns (uint256) {
        if (pendingDailyLimitAt != 0 && block.timestamp >= pendingDailyLimitAt) return pendingDailyLimit;
        return dailyLimit;
    }

    /// @notice What can still leave at once today.
    function instantLeftToday() public view returns (uint256) {
        uint256 limit = currentDailyLimit();
        uint256 spent = block.timestamp / 1 days == spentDay ? spentToday : 0;
        return spent >= limit ? 0 : limit - spent;
    }

    /// @notice The exact bytes the owner signs. `a` and `b` are the action's arguments: (to, amount) for Withdraw,
    /// (id, 0) for Cancel, (newDailyLimit, 0) for SetDailyLimit.
    function message(Action action, uint256 a, uint256 b, uint256 nonce_, uint256 deadline)
        public
        view
        returns (bytes memory)
    {
        return abi.encode(DOMAIN, block.chainid, address(this), uint8(action), a, b, nonce_, deadline);
    }

    // ---------------------------------------------------------------- owner actions (signed)

    /// @notice Withdraw `amount` wei to `to`. Paid at once while within today's limit; otherwise queued for 24 hours.
    function withdraw(address to, uint256 amount, uint256 deadline, bytes calldata signature)
        external
        nonReentrant
        returns (bool paidNow, uint256 pendingId)
    {
        if (to == address(0) || to == address(this)) revert BadRecipient();
        if (amount == 0 || amount % UQOR != 0) revert BadAmount();
        uint256 free = available();
        if (amount > free) revert InsufficientBalance(free, amount);
        uint256 n = _authorise(Action.Withdraw, uint256(uint160(to)), amount, deadline, signature);

        _applyDueLimit();
        uint256 today = block.timestamp / 1 days;
        if (today != spentDay) {
            spentDay = today;
            spentToday = 0;
        }
        if (spentToday + amount <= dailyLimit) {
            spentToday += amount;
            emit Withdrawn(to, amount, n);
            _pay(to, amount);
            return (true, 0);
        }
        pendingId = nextPendingId++;
        uint256 releaseAt = block.timestamp + WAIT;
        pending[pendingId] = Pending({to: to, releaseAt: uint64(releaseAt), open: true, amount: amount});
        reserved += amount;
        emit WithdrawalQueued(pendingId, to, amount, releaseAt, n);
        return (false, pendingId);
    }

    /// @notice Cancel a queued withdrawal; the money stays in the vault.
    function cancel(uint256 id, uint256 deadline, bytes calldata signature) external nonReentrant {
        Pending storage p = pending[id];
        if (!p.open) revert NotPending(id);
        uint256 n = _authorise(Action.Cancel, id, 0, deadline, signature);
        p.open = false;
        reserved -= p.amount;
        emit WithdrawalCancelled(id, n);
    }

    /// @notice Change the daily limit. Lowering it applies at once; raising it waits 24 hours.
    function setDailyLimit(uint256 newLimit, uint256 deadline, bytes calldata signature) external nonReentrant {
        uint256 n = _authorise(Action.SetDailyLimit, newLimit, 0, deadline, signature);
        _applyDueLimit();
        if (newLimit <= dailyLimit) {
            dailyLimit = newLimit;
            pendingDailyLimit = 0;
            pendingDailyLimitAt = 0;
            emit DailyLimitChanged(newLimit, n);
        } else {
            pendingDailyLimit = newLimit;
            pendingDailyLimitAt = block.timestamp + WAIT;
            emit DailyLimitRaiseQueued(newLimit, block.timestamp + WAIT, n);
        }
    }

    // ---------------------------------------------------------------- anyone

    /// @notice Pay out a queued withdrawal once its 24 hours have passed. Anyone may call it; the money only goes to
    /// the recipient the owner signed for.
    function release(uint256 id) external nonReentrant {
        Pending storage p = pending[id];
        if (!p.open) revert NotPending(id);
        if (block.timestamp < p.releaseAt) revert NotYet(p.releaseAt);
        p.open = false;
        uint256 amount = p.amount;
        address to = p.to;
        reserved -= amount;
        emit WithdrawalReleased(id, to, amount);
        _pay(to, amount);
    }

    // ---------------------------------------------------------------- internal

    function _authorise(Action action, uint256 a, uint256 b, uint256 deadline, bytes calldata signature)
        internal
        returns (uint256 n)
    {
        if (block.timestamp > deadline) revert Expired();
        n = nonce;
        QorePqc.requireSignature(owner, message(action, a, b, n, deadline), signature);
        nonce = n + 1;
    }

    function _applyDueLimit() internal {
        if (pendingDailyLimitAt != 0 && block.timestamp >= pendingDailyLimitAt) {
            dailyLimit = pendingDailyLimit;
            pendingDailyLimit = 0;
            pendingDailyLimitAt = 0;
            emit DailyLimitChanged(dailyLimit, nonce);
        }
    }

    /// @dev `to` is always a recipient the owner signed for (withdraw) or that a signed withdrawal queued (release).
    function _pay(address to, uint256 amount) internal {
        // forge-lint: disable-next-line(arbitrary-send-eth)
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}

// src/VaultFactory.sol

/// @title VaultFactory
/// @notice Creates one SavingsVault per QoreChain account. The vault's owner is always an account with a registered,
/// proven ML-DSA-87 key. `createVault` makes the caller the owner (the wallet calls it inside a one-transaction EVM
/// window scoped to this factory, with the first deposit as its value: if anyone raced that window with the seed
/// phrase, the money would still land in the owner's own new vault). `createVaultFor` lets anyone submit the creation
/// for an owner who signed it with their post-quantum key.
contract VaultFactory {
    /// @notice Domain tag for the owner's signed creation request.
    bytes32 public constant DOMAIN = "Kannuki:vault-factory:v1";

    /// @notice The vault of each owner (zero if none).
    mapping(address owner => address vault) public vaultOf;

    event VaultCreated(address indexed owner, address indexed vault, uint256 dailyLimit, uint256 firstDeposit);

    error VaultExists(address vault);
    error Expired();

    /// @notice Create the caller's vault, with `msg.value` as the first deposit.
    function createVault(uint256 dailyLimit) external payable returns (address vault) {
        QorePqc.provenKey(msg.sender);
        return _create(msg.sender, dailyLimit);
    }

    /// @notice The exact bytes an owner signs to have their vault created by someone else.
    function createMessage(address owner, uint256 dailyLimit, uint256 deadline) public view returns (bytes memory) {
        return abi.encode(DOMAIN, block.chainid, address(this), owner, dailyLimit, deadline);
    }

    /// @notice Create `owner`'s vault on their signed request (anyone may submit it), with `msg.value` as a deposit.
    function createVaultFor(address owner, uint256 dailyLimit, uint256 deadline, bytes calldata signature)
        external
        payable
        returns (address vault)
    {
        if (block.timestamp > deadline) revert Expired();
        QorePqc.requireSignature(owner, createMessage(owner, dailyLimit, deadline), signature);
        return _create(owner, dailyLimit);
    }

    function _create(address owner, uint256 dailyLimit) internal returns (address vault) {
        address existing = vaultOf[owner];
        if (existing != address(0)) revert VaultExists(existing);
        vault = address(new SavingsVault{value: msg.value}(owner, dailyLimit));
        vaultOf[owner] = vault;
        emit VaultCreated(owner, vault, dailyLimit, msg.value);
    }
}

