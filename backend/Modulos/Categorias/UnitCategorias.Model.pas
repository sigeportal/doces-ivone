unit UnitCategorias.Model;

interface

uses
  {$IFDEF PORTALORM}
  UnitPortalORM.Model,
  {$ELSE}
  UnitBancoDeDados.Model,
  {$ENDIF}
  UnitFuncoesComuns, 
  UnitProdutos.Model;

type
	[TNomeTabela('CATEGORIAS', 'CAT_CODIGO')]
	TCategorias = class(TTabela)
	private
		FCodigo: integer;
    FNome: string;
    Fimagem: string;
	public
		[TCampo('CAT_CODIGO', 'INTEGER NOT NULL PRIMARY KEY')]
		property Codigo: integer read FCodigo write FCodigo;
    [TCampo('CAT_NOME', 'VARCHAR(50)')]
    property Nome: string read FNome write FNome;
    [TCampo('CAT_IMAGEM', 'BLOB SUB_TYPE 1 SEGMENT SIZE 16384')]
    property imagem: string read FImagem write FImagem;

	end;

  [TNomeTabela('CAT_ADICIONAIS', 'CAT_CODIGO')]
  TCatAdicionais = class(TTabela)
    private
      FCodigo: integer;
      FCodigoCat: integer;
      FCodigoAdi: integer;

    public
      [TCampo('CAT_CODIGO', 'INTEGER NOT NULL PRIMARY KEY')]
      property Codigo: integer read FCodigo write FCodigo;
      [TCampo('CAT_COD_CAT', 'INTEGER')]
      property CodigoCat: integer read FCodigoCat write FCodigoCat;
      [TCampo('CAT_COD_ADI', 'INTEGER')]
      property CodigoAdi: integer read FCodigoAdi write FCodigoAdi;

  end;
implementation

end.
