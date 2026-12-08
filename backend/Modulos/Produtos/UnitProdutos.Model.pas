unit UnitProdutos.Model;

interface

uses
  {$IFDEF PORTALORM}
  UnitPortalORM.Model, UnitSubProdutos.Model,
  {$ELSE}
  UnitBancoDeDados.Model,
  {$ENDIF}
  UnitFuncoesComuns;

type
	[TNomeTabela('PRODUTOS', 'PRO_CODIGO')]
	TProdutos = class(TTabela)
	private
		FCodigo: integer;
    FNome: string;
    FValor: Currency;
    FImagem: string;
    FCodCategoria: integer;
    FDescricao: string;
    FEstado: integer;
    FOpcoes: TArray<TTabela>;
	public
		[TCampo('PRO_CODIGO', 'INTEGER NOT NULL PRIMARY KEY')]
		property Codigo: integer read FCodigo write FCodigo;
    [TCampo('PRO_NOME', 'VARCHAR(200)')]
    property Nome: string read FNome write FNome;
    [TCampo('PRO_VALOR', 'NUMERIC(12,4)')]
    property Valor: Currency read FValor write FValor;
    [TCampo('PRO_IMAGEM', 'BLOB SUB_TYPE 1 SEGMENT SIZE 16384')]
    property Imagem: string read FImagem write FImagem;
    [TCampo('PRO_CAT', 'INTEGER')]
    property CodCategoria: integer read FCodCategoria write FCodCategoria;
    [TCampo('PRO_DESCRICAO', 'VARCHAR(200)')]
    property Descricao: string read FDescricao write FDescricao;
    [TCampo('PRO_ESTADO', 'INTEGER')]
    property Estado: integer read FEstado write FEstado;
    [TRelacionamento('SUBPRODUTOS', 'SUB_CODIGO', 'SUB_COD_PRO', TSubProdutos, TTipoRelacionamento.UmPraMuitos)]
    property opcoes: TArray<TTabela> read FOpcoes write FOpcoes;
	end;

implementation


end.
