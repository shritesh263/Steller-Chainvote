#![no_std]

use soroban_sdk::{
    contract, contractimpl, contracttype, symbol_short, Address, Env, String, Symbol
};

#[contracttype]
#[derive(Clone)]
pub struct Poll {
    pub id: u64,
    pub question: String,
    pub option_a: String,
    pub option_b: String,
    pub votes_a: u64,
    pub votes_b: u64,
    pub creator: Address,
    pub ends_at: u64,
    pub is_active: bool,
}

#[contracttype]
#[derive(Clone)]
pub struct ContractStats {
    pub total_polls: u64,
    pub total_votes: u64,
}

#[contracttype]
pub enum DataKey {
    Poll(u64),
    PollCount,
    Admin,
    Stats,
    VoterRecord(u64, Address),
}

#[contract]
pub struct ChainVoteContract;

#[contractimpl]
impl ChainVoteContract {
    pub fn initialize(env: Env, admin: Address) {
        if env.storage().instance().has(&DataKey::Admin) {
            panic!("Already initialized");
        }
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::PollCount, &0u64);
        env.storage().instance().set(&DataKey::Stats, &ContractStats { total_polls: 0, total_votes: 0 });
    }

    pub fn create_poll(env: Env, creator: Address, question: String, option_a: String, option_b: String, duration_hours: u64) -> u64 {
        creator.require_auth();
        let mut count: u64 = match env.storage().instance().get(&DataKey::PollCount) {
            Some(c) => c,
            None => 0,
        };
        count += 1;
        env.storage().instance().set(&DataKey::PollCount, &count);

        let ends_at = env.ledger().timestamp() + (duration_hours * 3600);
        let poll = Poll {
            id: count, question, option_a, option_b,
            votes_a: 0, votes_b: 0, creator, ends_at, is_active: true,
        };
        env.storage().persistent().set(&DataKey::Poll(count), &poll);

        let mut stats: ContractStats = match env.storage().instance().get(&DataKey::Stats) {
            Some(s) => s,
            None => ContractStats { total_polls: 0, total_votes: 0 },
        };
        stats.total_polls += 1;
        env.storage().instance().set(&DataKey::Stats, &stats);
        env.events().publish((symbol_short!("NEWPOLL"),), count);
        count
    }

    pub fn vote(env: Env, voter: Address, poll_id: u64, choice: Symbol) {
        voter.require_auth();
        let poll_key = DataKey::Poll(poll_id);
        if !env.storage().persistent().has(&poll_key) {
            panic!("Poll not found");
        }
        let mut poll: Poll = match env.storage().persistent().get(&poll_key) {
            Some(p) => p,
            None => panic!("Poll not found"),
        };
        if !poll.is_active || env.ledger().timestamp() >= poll.ends_at {
            panic!("Poll has ended");
        }
        let voter_key = DataKey::VoterRecord(poll_id, voter.clone());
        if env.storage().persistent().has(&voter_key) {
            panic!("Already voted");
        }
        if choice == symbol_short!("A") {
            poll.votes_a += 1;
        } else if choice == symbol_short!("B") {
            poll.votes_b += 1;
        } else {
            panic!("Invalid choice");
        }
        env.storage().persistent().set(&voter_key, &true);
        env.storage().persistent().set(&poll_key, &poll);

        let mut stats: ContractStats = match env.storage().instance().get(&DataKey::Stats) {
            Some(s) => s,
            None => ContractStats { total_polls: 0, total_votes: 0 },
        };
        stats.total_votes += 1;
        env.storage().instance().set(&DataKey::Stats, &stats);
        env.events().publish((symbol_short!("VOTE"),), poll_id);
    }

    pub fn get_poll(env: Env, poll_id: u64) -> Poll {
        let poll_key = DataKey::Poll(poll_id);
        match env.storage().persistent().get(&poll_key) {
            Some(p) => p,
            None => panic!("Poll not found"),
        }
    }

    pub fn get_poll_count(env: Env) -> u64 {
        match env.storage().instance().get(&DataKey::PollCount) {
            Some(c) => c,
            None => 0,
        }
    }

    pub fn get_stats(env: Env) -> ContractStats {
        match env.storage().instance().get(&DataKey::Stats) {
            Some(s) => s,
            None => ContractStats { total_polls: 0, total_votes: 0 },
        }
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{testutils::{Address as _, Ledger}, Env};

    #[test]
    fn test_initialize() {
        let env = Env::default();
        let cid = env.register_contract(None, ChainVoteContract);
        let client = ChainVoteContractClient::new(&env, &cid);
        client.initialize(&Address::generate(&env));
        assert_eq!(client.get_poll_count(), 0);
    }

    #[test]
    #[should_panic(expected = "Already initialized")]
    fn test_double_init_panics() {
        let env = Env::default();
        let cid = env.register_contract(None, ChainVoteContract);
        let client = ChainVoteContractClient::new(&env, &cid);
        let admin = Address::generate(&env);
        client.initialize(&admin);
        client.initialize(&admin);
    }

    #[test]
    fn test_create_poll_returns_id() {
        let env = Env::default();
        env.mock_all_auths();
        let cid = env.register_contract(None, ChainVoteContract);
        let client = ChainVoteContractClient::new(&env, &cid);
        client.initialize(&Address::generate(&env));
        let id = client.create_poll(&Address::generate(&env), &String::from_str(&env, "Q"), &String::from_str(&env, "A"), &String::from_str(&env, "B"), &24);
        assert_eq!(id, 1);
        assert_eq!(client.get_poll(&id).question, String::from_str(&env, "Q"));
    }

    #[test]
    fn test_vote_increments_correctly() {
        let env = Env::default();
        env.mock_all_auths();
        let cid = env.register_contract(None, ChainVoteContract);
        let client = ChainVoteContractClient::new(&env, &cid);
        client.initialize(&Address::generate(&env));
        let id = client.create_poll(&Address::generate(&env), &String::from_str(&env, "Q"), &String::from_str(&env, "A"), &String::from_str(&env, "B"), &24);
        client.vote(&Address::generate(&env), &id, &symbol_short!("A"));
        assert_eq!(client.get_poll(&id).votes_a, 1);
    }

    #[test]
    #[should_panic(expected = "Already voted")]
    fn test_double_vote_panics() {
        let env = Env::default();
        env.mock_all_auths();
        let cid = env.register_contract(None, ChainVoteContract);
        let client = ChainVoteContractClient::new(&env, &cid);
        client.initialize(&Address::generate(&env));
        let id = client.create_poll(&Address::generate(&env), &String::from_str(&env, "Q"), &String::from_str(&env, "A"), &String::from_str(&env, "B"), &24);
        let voter = Address::generate(&env);
        client.vote(&voter, &id, &symbol_short!("A"));
        client.vote(&voter, &id, &symbol_short!("B"));
    }

    #[test]
    #[should_panic(expected = "Invalid choice")]
    fn test_invalid_choice_panics() {
        let env = Env::default();
        env.mock_all_auths();
        let cid = env.register_contract(None, ChainVoteContract);
        let client = ChainVoteContractClient::new(&env, &cid);
        client.initialize(&Address::generate(&env));
        let id = client.create_poll(&Address::generate(&env), &String::from_str(&env, "Q"), &String::from_str(&env, "A"), &String::from_str(&env, "B"), &24);
        client.vote(&Address::generate(&env), &id, &symbol_short!("C"));
    }
}
