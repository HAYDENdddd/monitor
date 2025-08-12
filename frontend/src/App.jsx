import React, { useState, useEffect } from 'react'
import { useAccount, useDisconnect } from 'wagmi'
import { RefreshCw, Wallet, LogOut } from 'lucide-react'
import axios from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001'

function App() {
  const { address, isConnected } = useAccount()
  const { disconnect } = useDisconnect()
  const [transfers, setTransfers] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const fetchTransfers = async () => {
    if (!address) return
    
    setLoading(true)
    setError(null)
    
    try {
      const response = await axios.get(`${API_BASE_URL}/api/transfers/${address}`)
      setTransfers(response.data.transfers || [])
    } catch (err) {
      setError('Failed to fetch transfer data. Please make sure the backend is running.')
      console.error('Error fetching transfers:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (isConnected && address) {
      fetchTransfers()
    }
  }, [isConnected, address])

  const formatAddress = (addr) => {
    if (!addr) return ''
    return `${addr.slice(0, 6)}...${addr.slice(-4)}`
  }

  const formatAmount = (amount, decimals = 18) => {
    const value = BigInt(amount) / BigInt(10 ** decimals)
    return value.toString()
  }

  const formatDate = (timestamp) => {
    return new Date(timestamp * 1000).toLocaleString()
  }

  if (!isConnected) {
    return (
      <div className="container">
        <div className="connect-prompt">
          <Wallet size={48} style={{ margin: '0 auto 16px', color: '#3b82f6' }} />
          <h2>Connect Your Wallet</h2>
          <p>Please connect your wallet to view your ERC20 transfer history.</p>
          <w3m-button />
        </div>
      </div>
    )
  }

  return (
    <div className="container">
      <header className="header">
        <h1>ERC20 Transfer Tracker</h1>
        <div className="wallet-section">
          <div className="wallet-info">
            Connected: {formatAddress(address)}
          </div>
          <button 
            onClick={() => disconnect()}
            className="refresh-btn"
            style={{ background: '#ef4444' }}
          >
            <LogOut size={16} />
            Disconnect
          </button>
        </div>
      </header>

      <div className="transfers-container">
        <div className="transfers-header">
          <h2>Transfer History</h2>
          <button 
            onClick={fetchTransfers}
            disabled={loading}
            className="refresh-btn"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="error">
            {error}
          </div>
        )}

        {loading ? (
          <div className="loading">
            <RefreshCw size={24} className="animate-spin" style={{ marginRight: '8px' }} />
            Loading transfers...
          </div>
        ) : transfers.length === 0 ? (
          <div className="empty-state">
            <p>No transfers found for this address.</p>
          </div>
        ) : (
          <div className="transfers-list">
            {transfers.map((transfer, index) => {
              const isIncoming = transfer.to_address.toLowerCase() === address.toLowerCase()
              
              return (
                <div key={index} className="transfer-item">
                  <div className="transfer-header">
                    <span className={`transfer-type ${isIncoming ? 'incoming' : 'outgoing'}`}>
                      {isIncoming ? 'Received' : 'Sent'}
                    </span>
                    <span className="transfer-amount">
                      {formatAmount(transfer.amount)} Tokens
                    </span>
                  </div>
                  
                  <div className="transfer-details">
                    <div className="transfer-detail">
                      <label>From:</label>
                      <span className="address">{transfer.from_address}</span>
                    </div>
                    <div className="transfer-detail">
                      <label>To:</label>
                      <span className="address">{transfer.to_address}</span>
                    </div>
                    <div className="transfer-detail">
                      <label>Transaction Hash:</label>
                      <span className="address">{transfer.transaction_hash}</span>
                    </div>
                    <div className="transfer-detail">
                      <label>Block Number:</label>
                      <span>{transfer.block_number}</span>
                    </div>
                    <div className="transfer-detail">
                      <label>Date:</label>
                      <span>{formatDate(transfer.timestamp)}</span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export default App